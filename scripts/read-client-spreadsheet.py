"""Read the OOXML client export (also when named .xls), without extra packages."""

import hashlib
import json
import posixpath
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

NS = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"


def read_workbook(path: Path) -> dict:
    with zipfile.ZipFile(path) as archive:
        strings = []
        if "xl/sharedStrings.xml" in archive.namelist():
            strings = [
                "".join(t.text or "" for t in item.findall(".//s:t", NS))
                for item in ET.fromstring(archive.read("xl/sharedStrings.xml")).findall("s:si", NS)
            ]
        relationships = {
            item.get("Id"): item.get("Target", "")
            for item in ET.fromstring(archive.read("xl/_rels/workbook.xml.rels"))
        }
        sheets = []
        workbook = ET.fromstring(archive.read("xl/workbook.xml"))
        for sheet in workbook.findall("s:sheets/s:sheet", NS):
            target = relationships[sheet.get(f"{{{REL}}}id")]
            part = target.lstrip("/") if target.startswith("/") else posixpath.normpath("xl/" + target)
            if not part.startswith("xl/"):
                raise ValueError("Invalid worksheet path")
            header = None
            records = []
            for row in ET.fromstring(archive.read(part)).findall("s:sheetData/s:row", NS):
                cells = {}
                for cell in row.findall("s:c", NS):
                    column = "".join(c for c in cell.get("r", "") if c.isalpha())
                    value = cell.find("s:v", NS)
                    kind = cell.get("t")
                    if kind == "s" and value is not None:
                        text = strings[int(value.text)]
                    elif kind == "inlineStr":
                        text = "".join(t.text or "" for t in cell.findall(".//s:t", NS))
                    else:
                        text = value.text or "" if value is not None else ""
                    if cell.find("s:f", NS) is not None:
                        raise ValueError(f"Formula found in {sheet.get('name')}!{cell.get('r')}; review before importing")
                    cells[column] = text
                if not any(value.strip() for value in cells.values()):
                    continue
                if header is None:
                    header = {column: text for column, text in cells.items() if text.strip()}
                    if len(set(header.values())) != len(header):
                        raise ValueError("Duplicate column headers")
                else:
                    if any(value.strip() and column not in header for column, value in cells.items()):
                        raise ValueError("Data found outside the declared columns")
                    records.append({"row": int(row.get("r")), "values": {title: cells.get(column, "") for column, title in header.items()}})
            sheets.append({"name": sheet.get("name"), "rows": records})
    return {"filename": path.name, "sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "sheets": sheets}


if __name__ == "__main__":
    try:
        print(json.dumps(read_workbook(Path(sys.argv[1])), ensure_ascii=True))
    except (ValueError, KeyError, zipfile.BadZipFile, ET.ParseError) as error:
        sys.exit(f"Spreadsheet read failed: {error}")
