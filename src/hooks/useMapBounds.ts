import { open } from 'react-native-quick-sqlite';

export interface MapBounds {
    sw: [number, number];
    ne: [number, number];
    center: [number, number];
    minZoom: number;
    maxZoom: number;
    sourceLayer: string;
}

export const getMapBounds = (dbPath: string): MapBounds => {
    console.log('Attaching DB from path:', dbPath);

    const db = open({ name: ':memory:' });
    db.execute(`ATTACH DATABASE '${dbPath}' AS mbtiles`);
    const { rows } = db.execute('SELECT name, value FROM mbtiles.metadata');

    const meta: Record<string, string> = {};
    for (let i = 0; i < rows.length; i++) {
        const row = rows.item(i);
        meta[row.name] = row.value;
    }
    console.log("Meta: ", meta);

    db.execute('DETACH DATABASE mbtiles');
    db.close();

    const [minLng, minLat, maxLng, maxLat] = meta.bounds.split(',').map(Number);

    // Center bounds se calculate
    const centerLng = (minLng + maxLng) / 2;
    const centerLat = (minLat + maxLat) / 2;

    const jsonMeta = JSON.parse(meta.json);
    const sourceLayer = jsonMeta.vector_layers?.[0]?.id ?? 'Block Boundary';

    return {
        sw: [minLng, minLat],
        ne: [maxLng, maxLat],
        center: [centerLng, centerLat],
        minZoom: Number(meta.minzoom),
        maxZoom: Number(meta.maxzoom),
        sourceLayer,
    };
};