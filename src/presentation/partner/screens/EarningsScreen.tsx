import React, { useCallback, useState } from 'react';
import { RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { PartnerIncomeReport } from '../../../core/api/partner.types';
import { partnerApi } from '../../../core/api/partnerApi';
import { KitchenCard, KitchenPage, KitchenState, ScreenHeading, ui } from '../KitchenUI';
import { earningsLabels, money } from '../operations';
import { kitchen as c } from '../theme';
import { partnerDirectQaEnabled } from '../../../core/config/env';
import { DirectBill } from './DirectBill';

export function EarningsScreen() {
  const [invoices,setInvoices]=useState<Awaited<ReturnType<typeof partnerApi.commissionInvoices>>['rows']|null>();
  const [report, setReport] = useState<PartnerIncomeReport | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (refresh = false) => {
    setError(false);
    if (refresh) setRefreshing(true);
    else setLoading(true);
    try { setReport(await partnerApi.getIncomeReport()); }
    catch { setError(true); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useFocusEffect(useCallback(() => {
    let active=true;
    setInvoices(undefined);
    void load();
    partnerApi.commissionInvoices().then(result=>{if(active)setInvoices(result.rows)}).catch(()=>{if(active)setInvoices(null)});
    return ()=>{active=false};
  }, [load]));

  return <KitchenPage refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} colors={[c.action]} />}>
    <ScreenHeading title="Earnings" />
    {partnerDirectQaEnabled && <DirectBill/>}
    {loading ? <KitchenState kind="loading" title="Loading earnings" /> : error ?
      <KitchenState kind="error" title="Earnings couldn’t load" retry={() => void load(true)} /> : report ? <>
        <KitchenCard dark>
          <Text style={styles.darkLabel}>{earningsLabels.total}</Text>
          <Text style={styles.total}>{money(report.totalIncome)}</Text>
          {!!report.unavailableManagedOrderCount && <Text style={styles.darkLabel}>Totals exclude orders with unavailable agreed food amounts.</Text>}
          <View style={ui.row}>
            {[{ label: earningsLabels.current, value: report.thisMonth }, { label: earningsLabels.previous, value: report.lastMonth }].map(period =>
              <View key={period.label} style={styles.period}>
                <Text style={styles.darkLabel}>{period.label}</Text>
                <Text style={styles.periodAmount}>{money(period.value)}</Text>
              </View>)}
          </View>
        </KitchenCard>
        <KitchenCard>
          <Text accessibilityRole="header" style={ui.heading}>{earningsLabels.breakdown}</Text>
          {report.monthlyBreakdown?.length ? report.monthlyBreakdown.map(month =>
            <View key={month.month} style={styles.row}>
              <View style={styles.detail}>
                <Text style={styles.label}>{month.month}</Text>
                <Text style={ui.body}>{month.orders} {month.orders === 1 ? 'order' : 'orders'} · {money(month.avgOrderValue)} average</Text>
              </View>
              <Text style={styles.amount}>{money(month.revenue)}</Text>
            </View>) : <Text style={ui.body}>No monthly income entries yet.</Text>}
        </KitchenCard>
        <KitchenCard>
          <Text accessibilityRole="header" style={ui.heading}>Recent order income</Text>
          {report.orderBreakdown?.length ? report.orderBreakdown.slice(0, 20).map(order =>
            <View key={order.orderId} style={styles.row}>
              <View style={styles.detail}>
                <Text style={styles.label}>Order #{order.orderId.slice(0, 8)}</Text>
                <Text style={ui.body}>{new Date(order.createdAt).toLocaleDateString('en-IN')}</Text>
              </View>
              <Text style={styles.amount}>{money(order.orderIncome ?? undefined)}</Text>
            </View>) : <Text style={ui.body}>No confirmed order income yet.</Text>}
          <Text style={ui.body}>Amounts are based on confirmed-payment orders and partner item prices.</Text>
        </KitchenCard>
      </> : <KitchenState kind="empty" title="No earnings report available" />}
  {invoices===null?<Text style={ui.body}>Commission invoices unavailable. Reopen Earnings to retry.</Text>:invoices?.length?<KitchenCard>
      <Text style={ui.heading}>Issued commission invoices</Text>
      {invoices.map(row=><View key={row.id}><Text style={ui.body}>{row.invoice_number} · Order #{row.order_id.slice(0,8)}</Text>
      <Text style={ui.body}>Invoice ₹{(row.totalPaise/100).toFixed(2)} · GST ₹{(row.gstPaise/100).toFixed(2)}</Text></View>)}
    </KitchenCard>:null}
  </KitchenPage>;
}

const styles = StyleSheet.create({
  darkLabel: { color: '#f4ded0', fontWeight: '700', fontSize: 13 },
  total: { color: c.surface, fontSize: 34, fontWeight: '800', fontVariant: ['tabular-nums'] },
  period: { flexGrow: 1, flexBasis: 110, backgroundColor: '#533d30', padding: 12, borderRadius: 10, gap: 4 },
  periodAmount: { color: c.surface, fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingTop: 9, borderTopWidth: 1, borderColor: c.border },
  detail: { flexGrow: 1, flexBasis: 130 },
  label: { color: c.ink, fontWeight: '700' },
  amount: { color: c.ink, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
