import { open } from 'react-native-quick-sqlite';
import pako from 'pako';
import { BlockStatusItem } from './buildColorExpression';
import { STATUS_COLORS, BlockStatus } from '../data/blockStatus';

// ── PBF helpers (same as before) ─────────────────────────────────────────────
const readVarint = (buf: Uint8Array, pos: number): [number, number] => {
    let result = 0, shift = 0;
    while (true) {
        const b = buf[pos++];
        result |= (b & 0x7F) << shift;
        if (!(b & 0x80)) break;
        shift += 7;
    }
    return [result, pos];
};

const parsePbf = (buf: Uint8Array) => {
    const fields: Array<[number, number, number | Uint8Array]> = [];
    let pos = 0;
    while (pos < buf.length) {
        try {
            let tag: number;
            [tag, pos] = readVarint(buf, pos);
            const fn = tag >> 3, wt = tag & 0x7;
            if (wt === 0) { let v: number;[v, pos] = readVarint(buf, pos); fields.push([fn, 0, v]); }
            else if (wt === 2) { let l: number;[l, pos] = readVarint(buf, pos); fields.push([fn, 2, buf.slice(pos, pos + l)]); pos += l; }
            else if (wt === 5) { fields.push([fn, 5, buf.slice(pos, pos + 4)]); pos += 4; }
            else if (wt === 1) { fields.push([fn, 1, buf.slice(pos, pos + 8)]); pos += 8; }
            else break;
        } catch { break; }
    }
    return fields;
};

const unpackVarints = (blob: Uint8Array): number[] => {
    const out: number[] = []; let pos = 0;
    while (pos < blob.length) { let v: number;[v, pos] = readVarint(blob, pos); out.push(v); }
    return out;
};

const decodeUtf8 = (buf: Uint8Array): string => {
    let str = '', i = 0;
    while (i < buf.length) {
        const b = buf[i];
        if (b < 0x80) { str += String.fromCharCode(b); i++; }
        else if ((b & 0xE0) === 0xC0) { str += String.fromCharCode(((b & 0x1F) << 6) | (buf[i + 1] & 0x3F)); i += 2; }
        else if ((b & 0xF0) === 0xE0) { str += String.fromCharCode(((b & 0x0F) << 12) | ((buf[i + 1] & 0x3F) << 6) | (buf[i + 2] & 0x3F)); i += 3; }
        else i++;
    }
    return str;
};

// ── Feature type ─────────────────────────────────────────────────────────────
export interface ParcelFeature {
    Unique_ID: string;
    completionStatus: BlockStatus;
    color: string;
    [key: string]: string;  // baaki saari properties bhi accessible
}

// ── Main ─────────────────────────────────────────────────────────────────────
export const extractTileData = (
    dbPath: string,
    statusArray: BlockStatusItem[] = []  // ← optional, default empty
): {
    keys: string[];
    features: ParcelFeature[];
    uniqueIDs: string[];
} => {
    try {
        // Status map — O(1) lookup
        const statusMap: Record<string, BlockStatus> = {};
        statusArray.forEach(item => { statusMap[item.Unique_ID] = item.status; });

        const db = open({ name: ':memory:' });
        db.execute(`ATTACH DATABASE '${dbPath}' AS mbtiles`);
        const { rows } = db.execute(`
            SELECT tile_data FROM mbtiles.tiles
            WHERE zoom_level = (SELECT MAX(zoom_level) FROM mbtiles.tiles)
            LIMIT 1
        `);
        db.execute('DETACH DATABASE mbtiles');
        db.close();

        let uint8 = new Uint8Array(rows.item(0).tile_data as ArrayBuffer);
        try { uint8 = pako.inflate(uint8); } catch { /* uncompressed */ }

        const allFeatures: ParcelFeature[] = [];
        let allKeys: string[] = [];

        for (const [fn, wt, val] of parsePbf(uint8)) {
            if (fn !== 3 || wt !== 2) continue;

            const layerFields = parsePbf(val as Uint8Array);
            const keys: string[] = [];
            const values: string[] = [];

            for (const [lfn, lwt, lval] of layerFields) {
                if (lfn === 3 && lwt === 2) keys.push(decodeUtf8(lval as Uint8Array));
                else if (lfn === 4 && lwt === 2) {
                    for (const [vfn, , vval] of parsePbf(lval as Uint8Array)) {
                        if (vfn === 1) values.push(decodeUtf8(vval as Uint8Array));
                    }
                }
            }
            allKeys.push(...keys);

            for (const [lfn, lwt, lval] of layerFields) {
                if (lfn !== 2 || lwt !== 2) continue;

                const props: Record<string, string> = {};
                for (const [ffn, fwt, fval] of parsePbf(lval as Uint8Array)) {
                    if (ffn === 2 && fwt === 2) {
                        const tags = unpackVarints(fval as Uint8Array);
                        for (let i = 0; i < tags.length - 1; i += 2) {
                            const k = keys[tags[i]];
                            const v = values[tags[i + 1]];
                            if (k && v !== undefined) props[k] = v;
                        }
                    }
                }

                if (Object.keys(props).length === 0) continue;

                // ✅ color & completionStatus inject karo
                const uid = props['Unique_ID'] ?? '';
                const status = statusMap[uid] ?? 'pending';

                allFeatures.push({
                    ...props,
                    Unique_ID: uid,
                    completionStatus: status,
                    color: STATUS_COLORS[status],
                });
            }
        }

        const uniqueIDs = [...new Set(allFeatures.map(f => f.Unique_ID).filter(Boolean))];

        console.log('Total features:', allFeatures.length);
        console.log('Sample feature:', allFeatures[0]);

        return { keys: [...new Set(allKeys)], features: allFeatures, uniqueIDs };

    } catch (e: any) {
        console.error('extractTileData error:', e.message);
        return { keys: [], features: [], uniqueIDs: [] };
    }
};

export const extractUniqueIDsFromMbtiles = (dbPath: string): string[] =>
    extractTileData(dbPath).uniqueIDs;

export const getFeatureByUniqueID = (
    dbPath: string,
    id: string,
    statusArray: BlockStatusItem[] = []
): ParcelFeature | null => {
    const { features } = extractTileData(dbPath, statusArray);
    return features.find(f => f.Unique_ID === id) ?? null;
};