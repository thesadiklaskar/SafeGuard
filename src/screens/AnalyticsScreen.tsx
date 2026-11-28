import React, {useEffect, useMemo, useState} from 'react';
import {ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View} from 'react-native';
import Svg, {Line, Rect, Text as SvgText} from 'react-native-svg';
import {AnalyticsPayload, DnsVpn} from '../native/DnsVpn';
import {colors, shadow} from '../theme';

const ranges = [
  {label: '1 Hour', hours: 1, buckets: 12},
  {label: '24 Hours', hours: 24, buckets: 24},
  {label: '7 Days', hours: 24 * 7, buckets: 7},
  {label: '30 Days', hours: 24 * 30, buckets: 30},
] as const;

type RangeHours = (typeof ranges)[number]['hours'];

const categoryInfo = [
  {key: 'adult', title: 'Adult Sites Blocked', icon: '🛡️', color: '#E16B63'},
  {key: 'gambling', title: 'Gambling Sites Blocked', icon: '🎲', color: '#B78A34'},
  {key: 'restricted', title: 'Ads & Restricted Media', icon: '📵', color: '#5D82D6'},
] as const;

export function AnalyticsScreen() {
  const [rangeHours, setRangeHours] = useState<RangeHours>(24);
  const [payload, setPayload] = useState<AnalyticsPayload>({events: []});
  const [loading, setLoading] = useState(true);
  const {width: screenWidth} = useWindowDimensions();

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    DnsVpn.getAnalytics(rangeHours)
      .then(value => {
        if (!cancelled) {
          setPayload(value);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPayload({events: []});
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [rangeHours]);

  const selected = ranges.find(item => item.hours === rangeHours) ?? ranges[1];
  const counts = useMemo(() => {
    const result = {adult: 0, gambling: 0, restricted: 0};
    payload.events.forEach(event => {
      if (event.category in result) {
        result[event.category as keyof typeof result] += 1;
      }
    });
    return result;
  }, [payload.events]);

  const chartData = useMemo(() => {
    const now = Date.now();
    const bucketSize = (selected.hours * 60 * 60 * 1000) / selected.buckets;
    const values = Array.from({length: selected.buckets}, () => 0);
    payload.events.forEach(event => {
      const offset = now - event.timestamp;
      if (offset >= 0 && offset <= selected.hours * 60 * 60 * 1000) {
        const index = Math.min(selected.buckets - 1, Math.floor((selected.hours * 60 * 60 * 1000 - offset) / bucketSize));
        values[index] += 1;
      }
    });
    return values.map((value, index) => {
      let label = '';
      if (rangeHours === 1) {
        label = index % 3 === 0 ? (index * 5 === 0 ? '55m' : `${60 - index * 5}m`) : '';
      } else if (rangeHours === 24) {
        label = index % 6 === 0 ? `${String(index).padStart(2, '0')}:00` : '';
      } else if (rangeHours === 168) {
        label = ['7d', '6d', '5d', '4d', '3d', '2d', '1d'][index] ?? '';
      } else {
        label = index % 5 === 0 ? `${index + 1}` : '';
      }
      return {value, label};
    });
  }, [payload.events, rangeHours, selected.hours, selected.buckets]);

  const chartWidth = Math.max(280, screenWidth - 54);
  const chartHeight = 196;
  const plotTop = 16;
  const plotBottom = 154;
  const maxValue = Math.max(4, ...chartData.map(item => item.value));
  const slot = chartWidth / chartData.length;
  const barWidth = Math.max(3, Math.min(15, slot * 0.56));

  return (
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.headingRow}>
        <View>
          <Text style={styles.eyebrow}>ON-DEVICE INSIGHTS</Text>
          <Text style={styles.heading}>Protection analytics</Text>
          <Text style={styles.subheading}>Private counts stored on this device</Text>
        </View>
        <View style={styles.lockIcon}><Text style={styles.lockIconText}>🔒</Text></View>
      </View>

      <View style={styles.rangeRow}>
        {ranges.map(item => (
          <TouchableOpacity
            key={item.label}
            onPress={() => setRangeHours(item.hours)}
            style={[styles.rangeTab, rangeHours === item.hours && styles.rangeTabActive]}>
            <Text style={[styles.rangeText, rangeHours === item.hours && styles.rangeTextActive]}>{item.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.totalCard}>
        <View style={styles.totalTop}>
          <Text style={styles.cardEyebrow}>TOTAL BLOCKED ATTEMPTS</Text>
          <Text style={styles.totalIcon}>↗</Text>
        </View>
        <Text style={styles.totalNumber}>{loading ? '—' : payload.events.length.toLocaleString()}</Text>
        <Text style={styles.totalCaption}>During the last {selected.label.toLowerCase()}</Text>
      </View>

      <View style={styles.chartCard}>
        <View style={styles.chartHeader}>
          <View>
            <Text style={styles.cardTitle}>Blocked activity</Text>
            <Text style={styles.cardHint}>{rangeHours === 720 ? '30-day trend' : `Last ${selected.label.toLowerCase()}`}</Text>
          </View>
          <View style={styles.chartLegend}><View style={styles.legendDot} /><Text style={styles.legendText}>Blocked</Text></View>
        </View>
        <Svg width={chartWidth} height={chartHeight}>
          {[0, 1, 2, 3].map(line => {
            const y = plotTop + (plotBottom - plotTop) * (line / 3);
            return <Line key={line} x1="0" y1={y} x2={chartWidth} y2={y} stroke="#E9EDF4" strokeDasharray="3 5" />;
          })}
          {chartData.map((item, index) => {
            const height = item.value === 0 ? 2 : Math.max(5, (item.value / maxValue) * (plotBottom - plotTop));
            const x = index * slot + (slot - barWidth) / 2;
            return (
              <React.Fragment key={index}>
                <Rect x={x} y={plotBottom - height} width={barWidth} height={height} rx={Math.min(5, barWidth / 2)} fill="#3978F6" opacity={item.value === 0 ? 0.16 : 0.94} />
                {item.label ? <SvgText x={index * slot + slot / 2} y="181" fontSize="9" fill="#8290A4" textAnchor="middle">{item.label}</SvgText> : null}
              </React.Fragment>
            );
          })}
        </Svg>
        {payload.events.length === 0 && !loading ? (
          <Text style={styles.emptyHint}>No blocked events recorded in this period yet.</Text>
        ) : null}
      </View>

      <Text style={styles.sectionTitle}>Category breakdown</Text>
      {categoryInfo.map(item => (
        <View key={item.key} style={styles.categoryCard}>
          <View style={[styles.categoryIcon, {backgroundColor: `${item.color}18`}]}>
            <Text style={styles.categoryIconText}>{item.icon}</Text>
          </View>
          <View style={styles.categoryText}>
            <Text style={styles.categoryTitle}>{item.title}</Text>
            <Text style={styles.categorySub}>Matched by local domain heuristic</Text>
          </View>
          <Text style={styles.categoryCount}>{counts[item.key]}</Text>
        </View>
      ))}
      <Text style={styles.footnote}>
        Analytics only include DNS responses classified as blocked (NXDOMAIN or 0.0.0.0). Domain-name categories are best-effort estimates, not authoritative labels from Control D.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {paddingHorizontal: 20, paddingTop: 18, paddingBottom: 28, gap: 16},
  headingRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  eyebrow: {fontSize: 10, letterSpacing: 1.5, fontWeight: '800', color: colors.primary, marginBottom: 5},
  heading: {fontSize: 25, fontWeight: '800', color: colors.text, letterSpacing: -0.6},
  subheading: {fontSize: 13, color: colors.muted, marginTop: 4},
  lockIcon: {width: 46, height: 46, borderRadius: 16, backgroundColor: '#EAF1FF', alignItems: 'center', justifyContent: 'center'},
  lockIconText: {fontSize: 20},
  categoryIconText: {fontSize: 20},
  rangeRow: {flexDirection: 'row', backgroundColor: '#EAEFF6', borderRadius: 14, padding: 4, justifyContent: 'space-between'},
  rangeTab: {flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 11},
  rangeTabActive: {backgroundColor: '#FFFFFF', ...shadow},
  rangeText: {fontSize: 11, fontWeight: '700', color: colors.muted},
  rangeTextActive: {color: colors.primary},
  totalCard: {backgroundColor: '#182A47', padding: 21, borderRadius: 22, ...shadow},
  totalTop: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  cardEyebrow: {color: '#B7C6DF', fontSize: 10, fontWeight: '800', letterSpacing: 1.2},
  totalIcon: {color: '#A9C5FF', fontSize: 23, fontWeight: '700'},
  totalNumber: {color: '#FFFFFF', fontSize: 42, fontWeight: '800', marginTop: 12, letterSpacing: -1.5},
  totalCaption: {color: '#C5D1E4', fontSize: 12, marginTop: 1},
  chartCard: {backgroundColor: colors.surface, padding: 17, borderRadius: 22, ...shadow},
  chartHeader: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12},
  cardTitle: {fontSize: 16, color: colors.text, fontWeight: '800'},
  cardHint: {fontSize: 11, color: colors.muted, marginTop: 3},
  chartLegend: {flexDirection: 'row', alignItems: 'center', gap: 6},
  legendDot: {width: 7, height: 7, borderRadius: 4, backgroundColor: '#3978F6'},
  legendText: {fontSize: 10, color: colors.muted, fontWeight: '700'},
  emptyHint: {fontSize: 12, color: colors.muted, textAlign: 'center', marginTop: -1},
  sectionTitle: {fontSize: 17, fontWeight: '800', color: colors.text, marginTop: 2},
  categoryCard: {backgroundColor: colors.surface, borderRadius: 17, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, ...shadow},
  categoryIcon: {width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center'},
  categoryText: {flex: 1},
  categoryTitle: {fontSize: 13, color: colors.text, fontWeight: '800'},
  categorySub: {fontSize: 10, color: colors.muted, marginTop: 3},
  categoryCount: {fontSize: 20, color: colors.text, fontWeight: '800'},
  footnote: {fontSize: 10, color: colors.muted, lineHeight: 16, paddingHorizontal: 2},
});
