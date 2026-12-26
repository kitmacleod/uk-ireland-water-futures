"""Map outlines and the place-name index.

Supply zones: Environment Agency boundaries, simplified for the web.
Nations and Irish counties: Natural Earth 1:10m. Places: GeoNames (over 1,000 people).
Each place is matched to its zone here with full-detail boundaries; the browser only uses the
simplified outlines for clicks on the map.
"""
import json
import subprocess
import tempfile
from pathlib import Path

import geopandas as gpd
import pandas as pd
from shapely.ops import unary_union

from common import OUT, load_config, write_json

COUNTY = {"Laoighis": "Laois", "North Tipperary": "Tipperary", "South Tipperary": "Tipperary",
          "Fingal": "Dublin", "South Dublin": "Dublin", "Dún Laoghaire–Rathdown": "Dublin"}
# GeoNames lists these Irish towns under their Irish names only. Both are searchable.
ENGLISH = {"Luimneach": "Limerick", "Gaillimh": "Galway", "Loch Garman": "Wexford", "Droichead Nua": "Newbridge",
           "Cluain Meala": "Clonmel", "An Muileann gCearr": "Mullingar", "An Ros": "Rush", "Trá Mhór": "Tramore",
           "Cill Airne": "Killarney", "Ráth Luirc": "Charleville", "Leifear": "Lifford"}
# Towns on a county border that the small-scale outlines put in the wrong county.
COUNTY_FIX = {"Waterford": "Waterford", "Bray": "Wicklow", "Bunclody": "Wexford"}
ALSO = {"Derry": "Londonderry"}
ZONE_NAMES = {"DCWSEW": "South East Wales Conjunctive Use System", "DCWHRF": "Hereford", "DCWALW": "Alwen and Dee"}


def polygons(g):
    """Drop stray lines and points left behind when an outline is repaired."""
    parts = [x for x in getattr(g, "geoms", [g]) if x.geom_type in ("Polygon", "MultiPolygon")]
    return unary_union(parts)


def simplify(gdf, name, percent):
    """Mapshaper keeps shared borders matching, which plain simplification does not."""
    with tempfile.TemporaryDirectory() as t:
        src = Path(t) / "in.geojson"
        gdf.to_file(src, driver="GeoJSON")
        subprocess.run(["npx", "--no-install", "mapshaper", str(src), "-simplify", f"{percent}%", "keep-shapes",
                        "-clean", "-o", str(OUT / name), "precision=0.0005", "format=geojson"], check=True)


def main():
    cfg = load_config()
    OUT.mkdir(parents=True, exist_ok=True)
    england = json.loads((OUT / "england.json").read_text())["zones"]

    z = gpd.read_file(cfg["zone_boundaries"]).to_crs(4326)
    z["id"] = z["rzcode"].str.strip()
    z["name"] = [england[i]["name"] if i in england else ZONE_NAMES.get(i, n.strip())
                 for i, n in zip(z["id"], z["wrz_name"])]
    z["company"] = z["company"].str.strip().replace({"Dwr Cymru Welsh Water": "Dŵr Cymru Welsh Water"})
    z["geometry"] = z.geometry.make_valid().map(polygons)
    z = z[["id", "name", "company", "geometry"]]

    a = gpd.read_file(cfg["admin1"]).to_crs(4326)
    a = a[a["iso_a2"].isin(["GB", "IE"])]
    a["geometry"] = a.geometry.make_valid()
    ie = a["iso_a2"] == "IE"
    a["nation"] = a["geonunit"].where(~ie, "Ireland")
    a["name"] = a["name"].replace(COUNTY).where(ie, a["nation"])
    land = a.dissolve(by=["nation", "name"]).reset_index()[["nation", "name", "geometry"]]
    print(land.groupby("nation").size().to_dict())

    simplify(z, "zones.geojson", 6)
    simplify(land, "land.geojson", 25)

    p = pd.DataFrame(json.loads(Path(cfg["places"]).read_text()))
    p = p[~p["code"].isin(["PPLX", "PPLL"])]  # drop parts of towns and tiny localities
    p = p[~((p["name"] == "Derry") & (p["nation"] == "Ireland"))]  # misplaced GeoNames record in County Cork
    p = gpd.GeoDataFrame(p, geometry=gpd.points_from_xy(p.lon, p.lat), crs=4326)
    bng, zb, lb = p.to_crs(27700), z.to_crs(27700), land.to_crs(27700)
    zj = gpd.sjoin_nearest(bng, zb[["id", "geometry"]], max_distance=2000).groupby(level=0)["id"].first()
    counties = lb[lb["nation"] == "Ireland"].rename(columns={"name": "area"})[["area", "geometry"]]
    lj = gpd.sjoin_nearest(bng[bng["nation"] == "Ireland"], counties).groupby(level=0)["area"].first()
    p["zone"], p["area"] = zj, lj
    irish = p["nation"] == "Ireland"
    p.loc[irish, "area"] = p["name"].map(COUNTY_FIX).fillna(p["area"])[irish]
    p["also"] = p["name"].where(irish & p["name"].isin(ENGLISH), p["name"].map(ALSO)).fillna("")
    p.loc[irish, "name"] = p["name"].replace(ENGLISH)[irish]
    # Scottish, Northern Irish and Irish places never belong to an England or Wales zone.
    p.loc[~p["nation"].isin(["England", "Wales"]), "zone"] = None
    rows = [[r.name_, r.nation, r.area if r.nation == "Ireland" else "", round(r.lon, 4), round(r.lat, 4),
             int(r.pop_), r.zone if isinstance(r.zone, str) else "", r.also]
            for r in p.rename(columns={"name": "name_", "pop": "pop_"}).sort_values("pop_", ascending=False).itertuples()]
    write_json("places.json", {"fields": ["name", "nation", "county", "lon", "lat", "population", "zone", "also"], "places": rows})
    print(len(rows), "places;", sum(1 for r in rows if r[1] == "England" and not r[6]), "English places with no zone")


if __name__ == "__main__":
    main()
