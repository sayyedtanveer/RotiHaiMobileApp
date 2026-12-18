import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { partnerApi } from '../../core/api/partnerApi';
import type { PartnerDeliveryState, PartnerManagedAction } from '../../core/api/partner.types';
import { KitchenButton, StatusBadge, ui } from './KitchenUI';
import { confirmationRemaining } from './managedDelivery';
import { useOrderActions } from './OrderActions';
import { money } from './operations';
import { kitchen as c } from './theme';

const routeLabels: Record<PartnerDeliveryState['route'], string> = {
  pending: 'Delivery decision pending',
  hotel_pending: 'Waiting for hotel rider confirmation',
  hotel_confirmed: 'Hotel rider confirmed',
  platform_offer: 'Waiting for a RotiHai rider',
  platform_assigned: 'RotiHai rider assigned',
  completed: 'Delivery completed',
  cancelled: 'Delivery cancelled',
  exception: 'Delivery needs support',
};
const entitlementLabels: Record<string, string> = {
  pending: 'Pending verified delivery', earned: 'Earned', paid: 'Paid', reversed: 'Reversed', voided: 'Voided',
};
const exceptionLabels: Record<string, string> = {
  approved_delivery_unavailable: 'The saved delivery agreement has no available route.',
  approved_platform_fallback_unavailable: 'The saved delivery agreement does not authorize a RotiHai rider.',
  hotel_confirmation_expired: 'The hotel rider was not confirmed before the deadline.',
  no_platform_rider_claimed: 'No RotiHai rider claimed the offer before it expired.',
};
const formLabels = {
  reject: 'Reason for rejection',
  request_platform: 'Reason for requesting a RotiHai rider',
  confirm_hotel: 'Hotel rider commitment reference',
} as const;
type Form = keyof typeof formLabels;

function amount(paise: number | null) {
  return money(paise === null ? undefined : paise / 100);
}

export function ManagedDeliverySection({ orderId, canAccept, refreshOrder, refreshVersion, showActionMessage }: {
  orderId: string;
  canAccept: boolean;
  refreshOrder: () => Promise<void>;
  refreshVersion: number;
  showActionMessage: (orderId: string, message: string | null) => void;
}) {
  const { busyId, submitManaged } = useOrderActions();
  const [state, setState] = useState<PartnerDeliveryState | null>(null);
  const [readReady, setReadReady] = useState(false);
  const [readError, setReadError] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [input, setInput] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const activeScreen = useRef(false);
  const request = useRef<AbortController | null>(null);
  const anchor = useRef(0);
  const expiredDeadline = useRef<string | null>(null);
  const previousRefresh = useRef(refreshVersion);
  const isActive = useCallback(() => activeScreen.current && AppState.currentState === 'active', []);

  const refresh = useCallback(async () => {
    if (!isActive()) return;
    request.current?.abort();
    const nextRequest = new AbortController();
    request.current = nextRequest;
    setReadReady(false);
    setReadError(false);
    try {
      const nextState = await partnerApi.getManagedDelivery(orderId, nextRequest.signal);
      if (!nextRequest.signal.aborted && isActive()) {
        anchor.current = performance.now();
        setElapsed(0);
        setState(nextState);
        setReadReady(true);
      }
    } catch {
      if (!nextRequest.signal.aborted && isActive()) setReadError(true);
    }
  }, [isActive, orderId]);

  useFocusEffect(useCallback(() => {
    activeScreen.current = true;
    void refresh();
    const appState = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        request.current?.abort();
        setReadReady(false);
      }
    });
    return () => {
      activeScreen.current = false;
      request.current?.abort();
      appState.remove();
    };
  }, [refresh]));

  useEffect(() => {
    if (previousRefresh.current === refreshVersion) return;
    previousRefresh.current = refreshVersion;
    void refresh();
  }, [refresh, refreshVersion]);

  const deadline = state?.route === 'hotel_pending' ? state.confirmationDeadline : null;
  useEffect(() => {
    if (!deadline) return;
    const timer = setInterval(() => {
      if (isActive()) setElapsed(performance.now() - anchor.current);
    }, 1000);
    return () => clearInterval(timer);
  }, [deadline, isActive]);

  const remaining = state ? confirmationRemaining(state, elapsed) : null;
  useEffect(() => {
    if (deadline && remaining === 0 && deadline !== expiredDeadline.current) {
      expiredDeadline.current = deadline;
      void refresh();
    }
  }, [deadline, remaining, refresh]);

  async function act(action: PartnerManagedAction) {
    if (!state || !readReady) return;
    showActionMessage(orderId, null);
    const error = await submitManaged(orderId, state.expectedRevision, action, isActive, async () => {
      await Promise.all([refresh(), refreshOrder()]);
    });
    showActionMessage(orderId, error);
    if (isActive() && !error) { setForm(null); setInput(''); }
  }

  function startForm(next: Form) {
    setInput('');
    setForm(next);
  }

  if (!state) return <View style={styles.section}>
    <Text style={ui.body} accessibilityLiveRegion="polite">{readError ? 'Delivery details couldn’t load.' : 'Loading delivery details…'}</Text>
    {readError && <KitchenButton secondary label="Refresh delivery" onPress={() => void refresh()} />}
  </View>;

  const allowed = state.allowedActions;
  const disabled = !readReady || busyId !== null;
  const confirmAvailable = allowed?.confirmHotel && remaining !== 0;
  const activeForm = form === 'reject' ? allowed?.reject : form === 'request_platform' ? allowed?.requestPlatform : form === 'confirm_hotel' && confirmAvailable;
  const hotelRoute = state.route === 'hotel_pending' || state.route === 'hotel_confirmed';
  const hotelMinimumRelevant = state.hotelSubtotalPaise !== null && state.hotelMinimumPaise > 0;
  const proposedCompensation = !state.entitlement && (hotelRoute || (state.route === 'pending' && allowed?.acceptHotel));
  const deadlineTime = deadline ? Date.parse(deadline) : NaN;
  const platformFallback = state.options?.platformFallback === true;
  const formLabel = form === 'request_platform' && !platformFallback ? 'Describe the delivery issue' : form && formLabels[form];

  function submitForm() {
    const text = input.trim();
    if (!text) return;
    if (form === 'confirm_hotel') void act({ type: 'confirm_hotel', commitmentReference: text });
    if (form === 'request_platform') void act({ type: 'request_platform', reason: text });
    if (form === 'reject') void act({ type: 'reject', reason: text });
  }

  return <View style={styles.section}>
    <StatusBadge label={routeLabels[state.route] ?? 'Delivery status unavailable'} positive={state.route === 'completed'} />
    <Text style={ui.body}>Food preparation · {state.prepared ? 'Ready' : state.foodAcceptedAt ? 'Accepted' : 'Awaiting acceptance'}</Text>
    {state.deliveryBlocker && <Text style={ui.body} accessibilityLiveRegion="polite">{state.deliveryBlocker}</Text>}
    {state.hotelSubtotalPaise !== null && <Text style={ui.body}>Agreed food subtotal · {amount(state.hotelSubtotalPaise)}</Text>}
    {hotelMinimumRelevant && <Text style={ui.body}>
      Hotel minimum · {amount(state.hotelMinimumPaise)}
      {state.hotelMinimumMet === true ? ' · Met' : state.hotelMinimumMet === false ? ' · Below minimum' : ' · Eligibility unavailable'}
    </Text>}
    {proposedCompensation && state.hotelCompensationPaise !== null && <Text style={ui.body}>
      Hotel delivery compensation if completed · {amount(state.hotelCompensationPaise)}
    </Text>}
    {state.entitlement && <Text style={ui.body}>
      Hotel delivery · {amount(state.entitlement.amountPaise)} · {entitlementLabels[state.entitlement.status] ?? state.entitlement.status}
      {state.entitlement.reversedPaise > 0 ? ' · Reversed ' + amount(state.entitlement.reversedPaise) : ''}
    </Text>}
    {Number.isFinite(deadlineTime) && <Text style={ui.body}>
      Confirm by {new Date(deadlineTime).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
    </Text>}
    {remaining !== null && <Text style={ui.body}>
      {remaining === 0 ? 'Confirmation window ended. Refresh for the next delivery step.'
        : `Confirm hotel rider in ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`}
    </Text>}
    {hotelRoute && state.commitmentReference && <Text style={ui.body}>Hotel commitment · {state.commitmentReference}</Text>}
    {hotelRoute && state.pickedUpAt && <Text style={ui.body}>Hotel pickup recorded. Support verifies proof before completion.</Text>}
    {state.route === 'exception' && <Text style={ui.body}>
      {state.exceptionReason ? exceptionLabels[state.exceptionReason] ?? 'Delivery requires review.' : 'Delivery requires review.'} Contact support.
    </Text>}
    {(readError || !allowed) && <>
      <Text style={ui.body} accessibilityLiveRegion="polite">Current delivery actions are unavailable.</Text>
      <KitchenButton secondary label="Refresh delivery" onPress={() => void refresh()} />
    </>}
    <View style={ui.row}>
      {allowed?.acceptFood && canAccept && <KitchenButton label="Accept food preparation" disabled={disabled}
        onPress={() => void act({ type: 'accept', deliveryRoute: 'review' })} />}
      {allowed?.acceptFood === undefined && allowed?.acceptHotel && canAccept && <KitchenButton label="Accept food and self-deliver" disabled={disabled}
        onPress={() => void act({ type: 'accept', deliveryRoute: 'hotel' })} />}
      {allowed?.acceptFood === undefined && allowed?.acceptPlatform && canAccept && <KitchenButton label="Accept food and request RotiHai rider" disabled={disabled}
        onPress={() => void act({ type: 'accept', deliveryRoute: 'platform' })} />}
      {allowed?.reject && <KitchenButton label="Reject order" secondary danger disabled={disabled} onPress={() => startForm('reject')} />}
      {allowed?.ready && <KitchenButton label="Mark ready" disabled={disabled} onPress={() => void act({ type: 'ready' })} />}
      {confirmAvailable && <KitchenButton label="Confirm hotel rider" disabled={disabled} onPress={() => startForm('confirm_hotel')} />}
      {allowed?.requestPlatform && <KitchenButton label={platformFallback ? 'Request RotiHai rider' : 'Report delivery issue'} secondary
        disabled={disabled} onPress={() => startForm('request_platform')} />}
      {allowed?.hotelPickup && state.commitmentReference && <KitchenButton label="Record hotel pickup" disabled={disabled}
        onPress={() => {
          if (state.commitmentReference) void act({ type: 'hotel_pickup', commitmentReference: state.commitmentReference });
        }} />}
    </View>
    {form && activeForm && formLabel && <View style={ui.stack}>
      <Text style={ui.body}>{formLabel}</Text>
      <TextInput accessibilityLabel={formLabel} value={input} onChangeText={setInput} editable={!disabled} maxLength={500}
        multiline={form !== 'confirm_hotel'} style={styles.input} />
      <View style={ui.row}>
        <KitchenButton label={form === 'reject' ? 'Confirm rejection' : 'Submit'} disabled={disabled || !input.trim()} onPress={submitForm} />
        <KitchenButton secondary label="Cancel" disabled={busyId !== null} onPress={() => setForm(null)} />
      </View>
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  section: { paddingTop: 10, borderTopWidth: 1, borderTopColor: c.border, gap: 8 },
  input: { minHeight: 44, padding: 9, borderWidth: 1, borderColor: c.border, borderRadius: 8, color: c.ink, backgroundColor: c.surface },
});
