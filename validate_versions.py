import json
import re

semver_regex = re.compile(r'^(\^|~)?\d+\.\d+\.\d+(-[a-zA-Z0-9.]+)?(\+[a-zA-Z0-9.]+)?$')

with open('package.json', 'r') as f:
    pkg = json.load(f)

for section in ['dependencies', 'devDependencies']:
    if section in pkg:
        for name, version in pkg[section].items():
            if not semver_regex.match(version):
                print(f"Invalid version in {section}: {name} -> {version}")
