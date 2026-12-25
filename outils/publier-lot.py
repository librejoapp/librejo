#!/usr/bin/env python3
"""Publie un lot partagé (.librejo) dans la bibliothèque livrée avec Librejo.

Un lot est un fichier créé dans Librejo (Administration › Contenu › Bibliothèque partagée › Partager les miens),
puis envoyé par mail. Avant de le publier, on le relit : aucun nom de personne, pas de coordonnées d'une structure.
Ce script refuse les lots qui contiennent des fiches d'annuaire : elles ne sont jamais publiques.

Usage (depuis la racine du dépôt) :
    python3 outils/publier-lot.py Lot-Mon-lot.librejo identifiant-du-lot [--emoji 🚐] [--demo]
    python3 outils/publier-lot.py --retirer identifiant-du-lot

Le lot est écrit dans appli/app/partages/<identifiant>.js et ajouté à appli/app/partages/index.js.
« --demo » : le lot n'apparaît que dans la démonstration en ligne (structure fictive).
"""
import json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIR = os.path.join(ROOT, 'appli', 'app', 'partages')
INDEX = os.path.join(DIR, 'index.js')
HEAD = "// Librejo : bibliothèque de modèles partagés entre structures (écrit par outils/publier-lot.py). Aucune donnée d'une structure.\nwindow.LJ_PARTAGES = "
EXT_OK = {'pdf', 'docx', 'doc', 'odt', 'rtf', 'xlsx', 'xls', 'ods', 'pptx', 'ppt', 'odp', 'png', 'jpg', 'jpeg'}

def lire_index():
    if not os.path.exists(INDEX): return []
    return json.loads(open(INDEX, encoding='utf-8').read().split('window.LJ_PARTAGES = ', 1)[1].rstrip().rstrip(';'))

def ecrire_index(L):
    os.makedirs(DIR, exist_ok=True)
    open(INDEX, 'w', encoding='utf-8').write(HEAD + json.dumps(L, ensure_ascii=False, indent=1) + ';\n')

def main(a):
    if len(a) == 2 and a[0] == '--retirer':
        L = [x for x in lire_index() if x['id'] != a[1]]; ecrire_index(L)
        f = os.path.join(DIR, a[1] + '.js')
        if os.path.exists(f): os.remove(f)
        print('Retiré :', a[1]); return
    if len(a) < 2: sys.exit(__doc__)
    src, ident = a[0], a[1]
    if not re.fullmatch(r'[a-z0-9-]{3,60}', ident): sys.exit('Identifiant : 3 à 60 lettres minuscules, chiffres ou tirets.')
    emoji = a[a.index('--emoji') + 1] if '--emoji' in a else ''
    lot = json.load(open(src, encoding='utf-8'))
    if lot.get('format') != 'librejo-lot': sys.exit('Ce fichier n’est pas un lot Librejo.')
    if lot.get('partenaires'): sys.exit('Ce lot contient des fiches d’annuaire : elles ne sont jamais publiées.')
    for d in lot.get('documents', []):
        if d.get('ext') not in EXT_OK: sys.exit('Type de document refusé : %s' % d.get('ext'))
    lot['id'] = ident
    if emoji: lot['emoji'] = emoji
    n = {'f': len(lot.get('formulaires', [])), 'd': len(lot.get('documents', [])), 's': len(lot.get('synonymes', [])), 'a': 0}
    if not (n['f'] or n['d'] or n['s']): sys.exit('Lot vide.')
    os.makedirs(DIR, exist_ok=True)
    js = json.dumps(lot, ensure_ascii=False).replace('</', '<\\/').replace('\u2028', '\\u2028').replace('\u2029', '\\u2029')
    open(os.path.join(DIR, ident + '.js'), 'w', encoding='utf-8').write(
        "// Librejo : lot partagé « %s ». Données seulement, relues avant publication.\n(window.LJ_LOTS=window.LJ_LOTS||{})[%s]=%s;\n" % (lot.get('titre', '').replace('\n', ' '), json.dumps(ident), js))
    fiche = {'id': ident, 'titre': lot.get('titre', ''), 'description': lot.get('description', ''), 'secteur': lot.get('secteur', 'tous'),
             'emoji': lot.get('emoji', ''), 'par': lot.get('par', ''), 'date': lot.get('date', ''), 'n': n}
    if '--demo' in a: fiche['demo'] = True
    L = [x for x in lire_index() if x['id'] != ident] + [fiche]
    ecrire_index(L)
    print('Publié :', ident, n)

if __name__ == '__main__': main(sys.argv[1:])
