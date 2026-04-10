import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet, Alert, View, Text, SafeAreaView,
  ActivityIndicator,
} from 'react-native';
import {
  BackgroundLayer, Camera, LineLayer, MapView,
  FillLayer, VectorSource,
  RasterSource, RasterLayer,
} from '@maplibre/maplibre-react-native';
import RNFS from 'react-native-fs';
import { getMapBounds, MapBounds } from './src/hooks/useMapBounds';
import { STATUS_COLORS } from './src/data/blockStatus'
import { buildColorExpression, BlockStatusItem } from './src/utils/buildColorExpression';
import { extractUniqueIDsFromMbtiles, getFeatureByUniqueID, } from './src/utils/extractFeaturesFromMbtiles';

export default function App() {
  const MAP_FILE_NAME = 'final.mbtiles';

  const [offlineMapUri, setOfflineMapUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mapBounds, setMapBounds] = useState<MapBounds | null>(null);
  const [allBlockIds, setAllBlockIds] = useState<string[]>([]);
  const [colorExpression, setColorExpression] = useState<any[]>(['literal', '#888888']);

  const cameraRef = useRef<any>(null); // ✅ Camera ref add karo
  const vectorSourceRef = useRef<any>(null);
  const sourceLayerID = mapBounds?.sourceLayer ?? 'Block Boundary';

  // Mock — future mein API se aayega
  const [blockStatuses] = useState<BlockStatusItem[]>([
    { Unique_ID: '03010315', status: 'completed' },
    { Unique_ID: '03010320', status: 'cancelled' },
    { Unique_ID: '03010324', status: 'in-complete' },
    { Unique_ID: '03010326', status: 'completed' },
    { Unique_ID: '03010328', status: 'cancelled' },
    { Unique_ID: '03010330', status: 'in-complete' },
    { Unique_ID: '03010332', status: 'completed' },
    { Unique_ID: '03010334', status: 'cancelled' },
    { Unique_ID: '03010336', status: 'in-complete' },
    { Unique_ID: '03010338', status: 'completed' },
  ]);

  // ─── Load map file on mount ───────────────────────────────────────────────
  useEffect(() => {
    const loadMap = async () => {
      try {
        setLoading(true);
        const destPath = `${RNFS.DocumentDirectoryPath}/${MAP_FILE_NAME}`;
        const exists = await RNFS.exists(destPath);

        if (exists) {
          const stat = await RNFS.stat(destPath);
          if (stat.size < 1000) {
            await RNFS.unlink(destPath);
            await RNFS.copyFileAssets(MAP_FILE_NAME, destPath);
          }
        } else {
          await RNFS.copyFileAssets(MAP_FILE_NAME, destPath);
        }

        setOfflineMapUri(destPath);

        const bounds = getMapBounds(destPath);
        console.log('sourceLayer from file:', bounds.sourceLayer); // ← kya print hota hai?
        setMapBounds(bounds);
        // ✅ Auto extract Unique IDs on load
        const ids = extractUniqueIDsFromMbtiles(destPath);
        setAllBlockIds(ids);
        console.log('Auto-extracted Block:', ids);

      } catch (err: any) {
        setError(`Error: ${err.message}`)
      } finally {
        setLoading(false);
      }
    };
    loadMap();
  }, []);

  useEffect(() => {
    if (allBlockIds.length === 0) return;
    const expression = buildColorExpression(allBlockIds, blockStatuses);
    setColorExpression(expression); // ✅ yeh line missing thi
  }, [allBlockIds, blockStatuses]);

  // ─── Legend ──────────────────────────────────────────────────────────────
  const Legend = () => (
    <View style={styles.legendBox}>
      {Object.entries(STATUS_COLORS).map(([status, color]) => (
        <View key={status} style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: color }]} />
          <Text style={styles.legendText}>{status}</Text>
        </View>
      ))}
    </View>
  );

  // ─── Press Handler ──────────────────────────────────────────────────────────────
  const handleMapPress = (e: any) => {
    const props = e.features[0]?.properties;
    if (!props) return;

    // Ya mbtiles se full object nikalo
    const fullFeature = getFeatureByUniqueID(offlineMapUri!, props['Unique_ID']);
    console.log('Full parcel data:', fullFeature);

    Alert.alert(
      props['Unique_ID'],
      Object.entries(fullFeature).map(([k, v]) => `${k}: ${v}`).join('\n')
    );
  }
  const pendingIds = allBlockIds.filter(id =>
    !blockStatuses.find(s => s.Unique_ID === id)
  );

  const nonPendingIds = blockStatuses.map(s => s.Unique_ID);
  // ─── Render ──────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.container}>

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Map Parcel Editor</Text>
        <Text style={styles.subtitle}>
          {MAP_FILE_NAME} — {allBlockIds.length > 0 ? `${allBlockIds.length} blocks loaded` : 'Press Extract to load blocks'}
        </Text>
        <Legend />
      </View>

      {/* Map */}
      <View style={styles.mapContainer}>
        {loading && (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color="#007AFF" />
            <Text style={styles.loadingText}>Loading map...</Text>
          </View>
        )}
        {error && (
          <View style={styles.centerContainer}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {offlineMapUri && !loading && !error && (
          <MapView
            logoEnabled={false}
            style={styles.map}
          >
            <BackgroundLayer
              id="bg"
              style={{ backgroundColor: '#1a1a2e' }}
            />

            {mapBounds && (
              <Camera
                ref={cameraRef}  // ✅ add karo
                defaultSettings={{
                  bounds: {
                    sw: mapBounds.sw,
                    ne: mapBounds.ne,
                    paddingLeft: 40,
                    paddingRight: 40,
                    paddingTop: 40,
                    paddingBottom: 40,
                  },
                }}
              />
            )}

            {/* OSM Basemap */}
            <RasterSource
              id="osm-basemap"
              tileUrlTemplates={['https://a.tile.openstreetmap.org/{z}/{x}/{y}.png']}
              tileSize={256} maxZoomLevel={19}  // ✅ add karo

            >
              <RasterLayer
                id="osm-basemap-layer"
                style={{ rasterOpacity: 1 }}
              />
            </RasterSource>

            {/* Vector layer — status colors */}
            <VectorSource
              onPress={handleMapPress}
              id="offlineVectorSource"
              tileUrlTemplates={[`mbtiles://${offlineMapUri}`]}
              ref={vectorSourceRef}
              minZoomLevel={mapBounds?.minZoom ?? 5}
              maxZoomLevel={mapBounds?.maxZoom ?? 12}
            >
              {/* 1. Fill layer — sab blocks */}
              <FillLayer
                key={`fill-${colorExpression.length}`}
                id="blockFill"
                sourceID="offlineVectorSource"
                sourceLayerID={sourceLayerID}
                style={{
                  fillColor: colorExpression as any,
                  fillOpacity: 0.5,
                }}
              />

              {/* Pending blocks border — neeche */}
              <LineLayer
                id="blockLinesPending"
                sourceID="offlineVectorSource"
                sourceLayerID={sourceLayerID}
                filter={['in', 'Unique_ID', ...pendingIds] as any}
                style={{
                  lineColor: '#ffffff',
                  lineWidth: 2,
                  lineOpacity: 1,
                }}
              />

              {/* Non-pending blocks border — upar, priority */}
              <LineLayer
                id="blockLinesStatus"
                sourceID="offlineVectorSource"
                sourceLayerID={sourceLayerID}
                filter={['in', 'Unique_ID', ...nonPendingIds] as any}
                style={{
                  lineColor: colorExpression as any,
                  lineWidth: 3,
                  lineOpacity: 1,
                }}
              />


            </VectorSource>


            {/* Extracted GeoJSON overlay */}
            {/* {extractedGeoJSON && (
              <ShapeSource id="extractedVectors" shape={extractedGeoJSON}>
                <FillLayer
                  id="extractedFill"
                  style={{
                    fillColor: ['get', 'color'],  // ← same
                    fillOpacity: 1,
                  }}
                />
                <LineLayer
                  id="extractedOutline"
                  style={{
                    lineColor: ['get', 'color'],  // ← same
                    lineWidth: 30,
                  }}
                />
              </ShapeSource>
            )} */}

          </MapView>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f0f0f0' },
  header: {
    paddingTop: 20,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    zIndex: 10,
  },
  title: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  subtitle: { fontSize: 12, color: '#666', marginTop: 4, marginBottom: 4 },
  legendBox: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingBottom: 6,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 8,
    marginVertical: 2,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 4,
  },
  legendText: { fontSize: 11, color: '#444' },
  actionsBox: {
    flexDirection: 'row',
    marginVertical: 8,
    paddingHorizontal: 10,
  },
  actionBtn: {
    marginHorizontal: 5,
    paddingVertical: 8,
    paddingHorizontal: 16,
    backgroundColor: '#007AFF',
    borderRadius: 8,
  },
  extractBtn: { backgroundColor: '#34C759' },
  actionText: { color: '#ffffff', fontSize: 13, fontWeight: '600' },
  mapContainer: { flex: 1 },
  map: { flex: 1 },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  loadingText: { marginTop: 10, fontSize: 16, color: '#666' },
  errorText: {
    fontSize: 16,
    color: '#d9534f',
    textAlign: 'center',
    paddingHorizontal: 20,
  },
});