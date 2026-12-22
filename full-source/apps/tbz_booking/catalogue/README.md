# Theatre catalogue intake

The catalogue is a development input for reviewing seating plans. The WordPress demo continues to use its own sample shows. Every cinema, address, screen and layout in `example.json` is fictional. Its PINs illustrate the required format.

## How to use it

1. Copy `example.json` to a working file. Each state contains districts, each district contains towns or cities, and each locality contains theatres. A theatre can contain multiple screens.
2. Give every state, district, locality, theatre, screen and layout a stable, unique ID. Use a new layout ID and effective date for each revision. Keep a physical seat's ID stable across revisions where the same seat can be identified. A screen retains its old layout versions.
3. Enter rows from the top of the operator's seating diagram to the bottom, preserving its orientation. Within a row enter positions from left to right. Use separate objects for seats, aisles and gaps. A seat's display label can skip numbers and repeat in another row. An aisle or gap contributes zero seats. Enter the independently reported row and screen capacities so the checker can reconcile them.
4. Enter the venue address, PIN and provenance. Each venue and layout needs a source type, a reference and an ISO date of evidence. For an operator plan, use a reviewable document reference without private contact details. Record the layout's effective date separately from the source date.
5. From the repository root run the checker and the regression tests with Python 3.

```sh
python3 catalogue/validate.py catalogue/example.json
python3 -m unittest discover -s catalogue -p 'test_*.py'
```

The checker exits with status 0 for valid input or status 1 for a data error and names its location. A file may contain a single state or both supported states. It may contain only the theatres already researched. Missing coverage belongs in the research backlog.

Passing checks establishes structural consistency. A reviewer still needs to match the PIN to the address, inspect the operator's source, compare the order and orientation of every row and approve any use of a venue's inventory. The validator performs no network calls, database writes or publishing.
