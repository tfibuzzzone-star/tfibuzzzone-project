# Movie Meter rapid-input regression

Draft-only patch for 6635. Old handler leaves outstanding fetch sequence current until debounce expires. New handler immediately increments sequence, hides stale pagination and clears old results; empty input retains featured-mode cancellation. Exact single replacement; no ratings/source change.

Old:
```js
search.addEventListener('input',function(){clearTimeout(timer);page=1;if(!search.value.trim()){showMode('featured');return}timer=setTimeout(render,300)});
```
New:
```js
search.addEventListener('input',function(){clearTimeout(timer);page=1;if(!search.value.trim()){showMode('featured');return}seq++;showMode('all');grid.replaceChildren();pager.hidden=true;status.textContent='Searching movies…';timer=setTimeout(render,300)});
```

Executed simulated handler tests with old and new logic (not browser):
```json
{
  "before": {
    "staleSuppressed": false,
    "firstCleared": false,
    "oneTimer": true,
    "clearCancels": true
  },
  "after": {
    "staleSuppressed": true,
    "firstCleared": true,
    "oneTimer": true,
    "clearCancels": true
  }
}
```
