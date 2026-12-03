# Gabarit JSON — produit formulé

Aucun produit réel n’est créé. Exemple vide uniquement :

```json
{
  "id": "",
  "type": "produit_formulé",
  "label": "",
  "composition": [
    {
      "entity_id": "",
      "role": ""
    }
  ],
  "ouvrage": [],
  "periode": {
    "debut": null,
    "fin": null
  },
  "source": null
}
```

Règles :
- `entity_id` doit correspondre à un ID existant dans `D.entities`.
- `ouvrage` est une liste sans valeur inventée.
- `periode.debut` et `periode.fin` restent `null` tant qu’une source ne les documente pas.
- L’entrée reste désactivée tant qu’elle n’est pas confirmée dans le dossier.
