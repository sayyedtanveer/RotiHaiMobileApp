import React, { useCallback, useRef, useState } from 'react';
import { Alert, Image, Modal, RefreshControl, StyleSheet, Switch, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { PartnerProduct } from '../../../core/api/partner.types';
import { partnerApi } from '../../../core/api/partnerApi';
import { ENV } from '../../../core/config/env';
import { openPartnerApplication, partnerApplicationAvailable } from '../../../core/auth/partnerApplication';
import { KitchenButton, KitchenCard, KitchenPage, KitchenState, KitchenTabsStrip, ScreenHeading, StatusBadge, ui } from '../KitchenUI';
import { money } from '../operations';
import { kitchen as c } from '../theme';

const modes = [
  { value: 'inherit', label: 'Use kitchen setting' },
  { value: 'instant', label: 'On demand' },
  { value: 'preorder', label: 'Preorder only' },
] as const;

function ProductPhoto({ product }: { product: PartnerProduct }) {
  const [failed, setFailed] = useState(false);
  let source: string | undefined;
  if (product.image) {
    try {
      const url = new URL(product.image, ENV.API_BASE_URL);
      if (url.protocol === 'http:' || url.protocol === 'https:') source = url.href;
    } catch {}
  }
  return source && !failed
    ? <Image accessible={false} source={{ uri: source }} onError={() => setFailed(true)} style={styles.photo} />
    : <View accessible={false} style={[styles.photo, styles.placeholder]}><Text style={ui.heading}>{product.name.slice(0, 1).toUpperCase()}</Text></View>;
}

export function MenuScreen() {
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [selected, setSelected] = useState('');
  const [products, setProducts] = useState<PartnerProduct[]>([]);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<PartnerProduct | null>(null);
  const active = useRef(false);
  const revision = useRef(0);
  const reads = useRef(0);

  const load = useCallback(async (refresh = false) => {
    const request = ++reads.current;
    const version = revision.current;
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError(false);
    const [list, groups] = await Promise.allSettled([partnerApi.getProducts(), partnerApi.getCategories()]);
    if (request !== reads.current) return;
    if (groups.status === 'fulfilled') setCategories(groups.value);
    if (list.status === 'rejected') setError(true);
    else if (version === revision.current && !active.current) setProducts(list.value);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function change(product: PartnerProduct, update: () => Promise<PartnerProduct>) {
    if (active.current) return;
    active.current = true;
    revision.current++;
    setBusyId(product.id);
    try {
      const result = await update();
      setProducts(previous => previous.map(item => item.id === product.id ? { ...item, ...result } : item));
    } catch {
      Alert.alert('Menu item couldn’t be updated', 'Refresh the menu and try again.');
    } finally {
      active.current = false;
      revision.current++;
      setBusyId(null);
    }
  }

  const groups = [{ key: '', label: 'All dishes' }, ...categories
    .filter(group => products.some(product => product.categoryId === group.id))
    .map(group => ({ key: group.id, label: group.name }))];
  const filter = groups.some(group => group.key === selected) ? selected : '';
  const visible = products.filter(product => !filter || product.categoryId === filter);

  return <><KitchenPage refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} colors={[c.action]} />}>
    <ScreenHeading title="Menu" detail="Manage individual dishes and how customers can order them." />
    {partnerApplicationAvailable && <KitchenButton label="Add or edit dishes online" secondary
      onPress={() => void openPartnerApplication('menu').catch(failure => Alert.alert('Menu setup unavailable', failure.message))} />}
    {loading ? <KitchenState kind="loading" title="Loading menu" /> : error ?
      <KitchenState kind="error" title="Menu couldn’t load" retry={() => void load(true)} /> : <>
        {groups.length > 1 ? <KitchenTabsStrip options={groups} active={filter} onChange={setSelected} /> : null}
        {visible.length ? visible.map(product => {
          const group = categories.find(category => category.id === product.categoryId);
          const mode = modes.find(option => option.value === (product.fulfillmentMode ?? 'inherit'));
          return <KitchenCard key={product.id}>
            <View style={styles.product}>
              <ProductPhoto key={product.image ?? '-'} product={product} />
              <View style={styles.info}>
                <Text accessibilityRole="header" style={ui.heading}>{product.name}</Text>
                <Text style={ui.body}>{[group?.name, money(product.hotelPrice ?? product.price)].filter(Boolean).join(' · ')}</Text>
              </View>
            </View>
            <View style={[ui.row, { justifyContent: 'space-between' }]}>
              <StatusBadge label={product.isAvailable ? 'Available' : 'Unavailable'} positive={product.isAvailable} />
              <Switch style={styles.switch} accessibilityLabel={product.name + ' availability'} disabled={busyId !== null}
                value={product.isAvailable} onValueChange={available => void change(product, () => partnerApi.setProductAvailability(product.id, available))}
                trackColor={{ false: c.border, true: '#a7d2b6' }} thumbColor={product.isAvailable ? c.success : c.surface} />
            </View>
            {product.description ? <Text style={ui.body} numberOfLines={2}>{product.description}</Text> : null}
            <Text style={ui.body}>Fulfillment · {mode?.label ?? 'See kitchen settings'}</Text>
            <KitchenButton label="Change fulfillment" secondary disabled={busyId !== null} busy={busyId === product.id}
              onPress={() => setEditing(product)} />
          </KitchenCard>;
        }) : <KitchenState kind="empty" title="No dishes found" detail="Contact your platform admin to add dishes to this menu." />}
      </>}
  </KitchenPage>
    <Modal visible={Boolean(editing)} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
      <View style={styles.overlay}>
        <View style={ui.card} accessibilityViewIsModal>
          <Text accessibilityRole="header" style={ui.heading}>Fulfillment for {editing?.name}</Text>
          {modes.map(option => {
            const selectedMode = option.value === (editing?.fulfillmentMode ?? 'inherit');
            return <KitchenButton key={option.value} label={option.label + (selectedMode ? ' · Current' : '')} secondary onPress={() => {
              setEditing(null);
              if (editing && !selectedMode) void change(editing, () => partnerApi.setProductFulfillmentMode(editing.id, option.value));
            }} />;
          })}
          <KitchenButton label="Cancel" secondary onPress={() => setEditing(null)} />
        </View>
      </View>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  product: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  photo: { height: 62, width: 62, borderRadius: 11 },
  placeholder: { alignItems: 'center', justifyContent: 'center', backgroundColor: c.pale },
  info: { flex: 1, gap: 4 },
  overlay: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: '#20170fb0' },
  switch: { minHeight: 44, minWidth: 44 },
});
