"""Turns data/advice.yaml (links to plans and water-saving advice) into JSON for the site."""
import yaml

from common import ROOT, write_json


def main():
    write_json("advice.json", yaml.safe_load((ROOT / "data" / "advice.yaml").read_text()))


if __name__ == "__main__":
    main()
