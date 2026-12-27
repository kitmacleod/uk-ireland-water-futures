"""Map outlines and the place-name index.

Supply zones: Environment Agency boundaries, simplified for the web.
Nations and Irish counties: Natural Earth 1:10m. Places: GeoNames (over 1,000 people), with the
other cities, towns and villages of Great Britain, their council areas and their Welsh and Gaelic
names from OS Open Names.
Each place is matched to its zone here with full-detail boundaries; the browser only uses the
simplified outlines for clicks on the map.
"""
import csv
import io
import json
import re
import subprocess
import tempfile
import unicodedata
import zipfile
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


SETTLEMENTS = ("City", "Town", "Village")
NOT_PLACES = ["Highland", "Brighton and Hove", "Runnymede"]  # council areas that OS lists as settlements
SAME_PLACE = 5000  # metres between the GeoNames and Ordnance Survey points for one place
SIMILAR_PLACE = 2000  # the same, where only the short names agree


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


def council_area(row):
    """"Caerdydd - Cardiff" becomes "Cardiff", and "City of Derby" becomes "Derby"."""
    name = (row["COUNTY_UNITARY"] or row["DISTRICT_BOROUGH"]).split(" - ")[-1]
    name = re.sub(r"^(the )?((City|County) of )?", "", name, flags=re.I)
    return name.removesuffix(" City")


def os_places(path):
    """Cities, towns and villages in OS Open Names, with the English name first."""
    rows = []
    with zipfile.ZipFile(path) as archive:
        header = next(n for n in archive.namelist() if n.endswith("Header.csv"))
        fields = archive.read(header).decode("utf-8-sig").strip().split(",")
        for name in (n for n in archive.namelist() if re.match(r"Data/.*\.csv$", n, re.I)):
            for row in csv.DictReader(io.TextIOWrapper(archive.open(name), "utf-8-sig"), fields):
                if row["TYPE"] != "populatedPlace" or row["LOCAL_TYPE"] not in SETTLEMENTS:
                    continue
                names = [row["NAME1"], row["NAME2"]]
                if row["NAME2_LANG"] == "eng":
                    names.reverse()
                rows.append({"name": names[0], "also": names[1], "nation": row["COUNTRY"], "area": council_area(row),
                             "x": float(row["GEOMETRY_X"]), "y": float(row["GEOMETRY_Y"])})
    p = pd.DataFrame(rows)
    p = p[~p["name"].isin(NOT_PLACES)]
    return gpd.GeoDataFrame(p, geometry=gpd.points_from_xy(p.x, p.y), crs=27700)


def plain(name):
    """Letters only, so that "Saint Bees" matches "St. Bees" and "Cwmbran" matches "Cwmbrân"."""
    letters = unicodedata.normalize("NFD", name.lower().replace("saint ", "st "))
    return re.sub(r"[^a-z]", "", letters)


def short(name):
    """Without the endings that only some lists use: "Staines-upon-Thames" becomes "staines"."""
    return plain(re.sub(r"^Royal |[ -](up)?on[ -].*$| Spa$| Garden City$", "", name, flags=re.I))


def add_os_places(p, survey):
    """Fills in council areas and second names for GeoNames places, then adds the places it lacks."""
    britain = p[p["nation"].isin(["England", "Scotland", "Wales"])].to_crs(27700)
    nearest = gpd.sjoin_nearest(britain, survey[["area", "geometry"]]).groupby(level=0)["area"].first()
    p["area"] = nearest
    exact, similar = {}, {}
    for row in survey.itertuples():
        for index, key in ((exact, plain), (similar, short)):
            for name in {key(row.name), key(row.also)} - {""}:
                index.setdefault(name, []).append(row)

    def closest(rows, point, limit):
        near = [(row.geometry.distance(point), row) for row in rows]
        distance, row = min(near, key=lambda pair: pair[0], default=(limit, None))
        return row if distance < limit else None

    used = set()
    for index, place in britain.iterrows():
        name, point = place["name"], place.geometry
        match = closest(exact.get(plain(name), []), point, SAME_PLACE)
        if match is None:
            match = closest(similar.get(short(name), []), point, SIMILAR_PLACE)
            if match is None:
                continue
            p.loc[index, "also"] = name
        else:
            p.loc[index, "also"] = match.also
        used.add(match.Index)
        p.loc[index, ["name", "area"]] = [match.name, match.area]
    extra = survey[~survey.index.isin(used)].to_crs(4326)
    extra = extra.assign(lon=extra.geometry.x, lat=extra.geometry.y, pop=0)
    return pd.concat([p, extra[[*p.columns.intersection(extra.columns)]]], ignore_index=True)


def position(row):
    """To about 10 m, or 100 m for the thousands of small places, which keeps the file small."""
    digits = 4 if row.pop_ else 3
    return round(row.lon, digits), round(row.lat, digits)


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
    p["also"] = p["name"].map(ALSO).fillna("")
    p = add_os_places(p, os_places(cfg["os_open_names"]))
    bng, zb, lb = p.to_crs(27700), z.to_crs(27700), land.to_crs(27700)
    zj = gpd.sjoin_nearest(bng, zb[["id", "geometry"]], max_distance=2000).groupby(level=0)["id"].first()
    counties = lb[lb["nation"] == "Ireland"].rename(columns={"name": "county"})[["county", "geometry"]]
    lj = gpd.sjoin_nearest(bng[bng["nation"] == "Ireland"], counties).groupby(level=0)["county"].first()
    p["zone"], p["county"] = zj, lj
    irish = p["nation"] == "Ireland"
    p.loc[irish, "county"] = p["name"].map(COUNTY_FIX).fillna(p["county"])[irish]
    p["also"] = p["name"].where(irish & p["name"].isin(ENGLISH), p["also"])
    p.loc[irish, "name"] = p["name"].replace(ENGLISH)[irish]
    # Scottish, Northern Irish and Irish places never belong to an England or Wales zone.
    p.loc[~p["nation"].isin(["England", "Wales"]), "zone"] = None
    p[["county", "area"]] = p[["county", "area"]].fillna("")
    p.loc[p["area"] == p["name"], "area"] = ""
    rows = [[r.name_, r.nation, r.county, *position(r),
             int(r.pop_), r.zone if isinstance(r.zone, str) else "", r.also, r.area]
            for r in p.rename(columns={"name": "name_", "pop": "pop_"}).sort_values(["pop_", "name_", "lat"], ascending=[False, True, True]).itertuples()]
    write_json("places.json", {"fields": ["name", "nation", "county", "lon", "lat", "population", "zone", "also", "area"], "places": rows})
    print(len(rows), "places;", sum(1 for r in rows if not r[5]), "from Ordnance Survey only;", sum(1 for r in rows if r[1] == "England" and not r[6]), "English places with no zone")


if __name__ == "__main__":
    main()
