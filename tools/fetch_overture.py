"""
Overture Maps(OSM 기반 오픈 지도)에서 트레치메 일대의 길·산장·봉우리·호수를 뽑아 GeoJSON으로 저장.
S3 공개 버킷을 익명으로 읽고, parquet row group의 bbox 통계로 필요한 부분만 내려받는다.

usage: AWS_CA_BUNDLE=... python3 tools/fetch_overture.py <out_dir> [release] [theme,theme...]
"""
import json
import os
import sys

import pyarrow.compute as pc
import pyarrow.fs as pafs
import pyarrow.parquet as pq
from shapely import wkb
from shapely.geometry import mapping

BBOX = tuple(float(v) for v in os.environ["BBOX"].split(",")) if os.environ.get("BBOX") else (12.205, 46.535, 12.460, 46.648)  # xmin, ymin, xmax, ymax
RELEASE = sys.argv[2] if len(sys.argv) > 2 else "2026-11-18.0"
BUCKET = "overturemaps-us-west-2/release/" + RELEASE

THEMES = {
    "segments": ("theme=transportation/type=segment", ["id", "geometry", "bbox", "class", "subclass", "subtype", "names", "routes", "road_flags", "sources"]),
    "places": ("theme=places/type=place", ["id", "geometry", "bbox", "names", "categories"]),
    "water": ("theme=base/type=water", ["id", "geometry", "bbox", "names", "subtype", "class"]),
    "land": ("theme=base/type=land", ["id", "geometry", "bbox", "names", "subtype", "class", "elevation"]),
    "buildings": ("theme=buildings/type=building", ["id", "geometry", "bbox", "names", "height", "num_floors", "roof_shape", "class"]),
    # OSM 시설물(전망대·야영장·안내소 등): 체크포인트 이름·좌표 확인용
    "infrastructure": ("theme=base/type=infrastructure", ["id", "geometry", "bbox", "names", "subtype", "class"]),
}


def stat(rg, schema_names, col):
    i = schema_names.index(col)
    return rg.column(i).statistics


def main():
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    s3 = pafs.S3FileSystem(anonymous=True, region="us-west-2", proxy_options=os.environ.get("HTTPS_PROXY"))
    only = sys.argv[3].split(",") if len(sys.argv) > 3 else list(THEMES)
    for key, (prefix, cols) in THEMES.items():
        if key not in only:
            continue
        files = [f for f in s3.get_file_info(pafs.FileSelector(f"{BUCKET}/{prefix}/")) if f.path.endswith(".parquet")]
        feats = []
        for f in files:
            pf = pq.ParquetFile(f.path, filesystem=s3)
            names = [pf.schema_arrow.field(i).name for i in range(len(pf.schema_arrow))]
            md = pf.metadata
            leaf = [md.schema.column(i).path for i in range(md.num_columns)]
            try:
                ix = {c: leaf.index(f"bbox.{c}") for c in ("xmin", "ymin", "xmax", "ymax")}
            except ValueError:
                continue
            hit = []
            for r in range(md.num_row_groups):
                rg = md.row_group(r)
                s = {c: rg.column(i).statistics for c, i in ix.items()}
                if any(v is None or not v.has_min_max for v in s.values()):
                    continue
                if s["xmin"].min > BBOX[2] or s["xmax"].max < BBOX[0] or s["ymin"].min > BBOX[3] or s["ymax"].max < BBOX[1]:
                    continue
                hit.append(r)
            if not hit:
                continue
            use = [c for c in cols if c in names]
            t = pf.read_row_groups(hit, columns=use)
            b = t.column("bbox")
            m = pc.and_(
                pc.and_(pc.less_equal(pc.struct_field(b, "xmin"), BBOX[2]), pc.greater_equal(pc.struct_field(b, "xmax"), BBOX[0])),
                pc.and_(pc.less_equal(pc.struct_field(b, "ymin"), BBOX[3]), pc.greater_equal(pc.struct_field(b, "ymax"), BBOX[1])),
            )
            t = t.filter(m)
            for row in t.to_pylist():
                g = wkb.loads(row.pop("geometry"))
                row.pop("bbox", None)
                feats.append({"type": "Feature", "geometry": mapping(g), "properties": row})
            print(f"  {key}: {f.path.rsplit('/', 1)[-1][:12]} row groups {len(hit)} -> {len(t)}", flush=True)
        with open(os.path.join(out, f"{key}.geojson"), "w") as fp:
            json.dump({"type": "FeatureCollection", "features": feats}, fp, default=str)
        print(f"{key}: {len(feats)} features")


if __name__ == "__main__":
    main()
