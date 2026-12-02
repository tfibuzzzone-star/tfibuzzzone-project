"""Package the TFIBuzzZone film credits plugin, including its reviewed headshots."""
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parent
output = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('tfbz-film-credits.zip')
with ZipFile(root / 'faces.zip') as images, ZipFile(output, 'w', ZIP_DEFLATED) as plugin:
    for name in ('tfbz-film-credits.php', 'films.json', 'credits.css', 'portraits.json'):
        plugin.write(root / name, 'tfbz-film-credits/' + name)
    for image in images.namelist():
        plugin.writestr('tfbz-film-credits/' + image, images.read(image))
