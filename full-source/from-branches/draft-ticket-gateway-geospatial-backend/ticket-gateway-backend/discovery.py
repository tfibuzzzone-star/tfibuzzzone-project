import math

def valid(lat, lon):
    return all(type(x) in (int, float) and math.isfinite(x) for x in (lat, lon)) and abs(lat) <= 90 and abs(lon) <= 180

def nearby(rows, lat, lon, radius=50):
    if not valid(lat, lon) or not 0 < radius <= 100:
        raise ValueError('Invalid location or radius')
    result = []
    for row in rows:
        a, b = row.get('lat'), row.get('lon')
        if not valid(a, b):
            continue
        p, q = map(math.radians, (lat, a))
        h = math.sin((q-p)/2)**2 + math.cos(p)*math.cos(q)*math.sin(math.radians(b-lon)/2)**2
        km = 12742*math.asin(math.sqrt(min(1,max(0,h))))
        if km <= radius:
            result.append(dict(row, distance_km=round(km,3)))
    return sorted(result, key=lambda r:r['distance_km'])[:100]
