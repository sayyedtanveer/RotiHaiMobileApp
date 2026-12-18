import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput } from 'react-native';
import { partnerApi } from '../../../core/api/partnerApi';
import type { PartnerDeliveryAgreement } from '../../../core/api/partner.types';
import { KitchenButton, KitchenCard, KitchenPage, KitchenState, ScreenHeading, StatusBadge, ui } from '../KitchenUI';
import { kitchen as c } from '../theme';

const modes: Record<string, string> = {
  platform_only: 'Platform Only', hotel_only: 'Hotel Self-Delivery', hybrid: 'Hybrid', unavailable: 'Unavailable',
};
const nextSteps: Record<string, string> = {
  platform_only_classification: 'RotiHai Riders deliver orders for this kitchen.',
  agreement_schema_missing: 'Contact support to complete delivery agreement setup.',
  effective_hotel_policy_missing: 'Ask Admin to review the current Hotel delivery policy.',
  kitchen_inactive: 'The kitchen account is inactive.',
  onboarding_not_approved: 'Complete the required onboarding steps.',
  partner_account_missing: 'Ask support to review the linked Partner account.',
  service_coverage_missing: 'Admin needs to configure Hotel coverage.',
  delivery_rates_missing: 'Admin needs to verify the delivery rates in your coverage area.',
  agreement_revision_changed: 'A revised policy needs new delivery terms.',
  agreement_missing: 'Wait for Admin to publish the delivery terms.',
  acceptance_missing: 'Read and accept the agreement below.',
  readiness_pending: 'Admin needs to approve delivery readiness.',
  readiness_revoked: 'Contact Admin to review revoked delivery readiness.',
  self_delivery_paused: 'Resume self-delivery when ready.',
};

const amount = (paise: number) => '₹' + (paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const date = (time: string) => new Date(time).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

export function DeliveryAgreementScreen() {
  const [view, setView] = useState<PartnerDeliveryAgreement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [checked, setChecked] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const alive = useRef(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await partnerApi.getDeliveryAgreement();
      if (alive.current) setView(data);
    } catch (error) {
      if (alive.current) setError(error instanceof Error ? error.message : 'Delivery agreement is unavailable.');
    } finally {
      if (alive.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    void refresh();
    return () => { alive.current = false; };
  }, [refresh]);

  async function send(command: Parameters<typeof partnerApi.updateDeliveryAgreement>[0]) {
    if (submitting.current || loading) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const data = await partnerApi.updateDeliveryAgreement(command);
      if (alive.current) {
        setView(data);
        setChecked(null);
        setReason('');
      }
    } catch (error) {
      if (alive.current) {
        await refresh();
        setError(error instanceof Error ? error.message : 'The request could not be saved.');
      }
    } finally {
      submitting.current = false;
      if (alive.current) setBusy(false);
    }
  }

  const agreement = view?.agreement;
  const terms = view?.terms;

  return <KitchenPage>
    <ScreenHeading title="My Delivery Agreement" />
    {loading && !view ? <KitchenState kind="loading" title="Loading delivery terms" /> : null}
    {error ? <KitchenState kind="error" title="Delivery agreement" detail={error} retry={() => void refresh()} /> : null}
    {view ? <>
      <KitchenCard>
        <StatusBadge label={modes[view.effectiveMode] ?? view.effectiveMode} positive={view.effectiveMode === 'hybrid'} />
        <Text style={ui.body}>Configured mode · {modes[view.configuredMode] ?? view.configuredMode}</Text>
        <Text style={ui.body}>Readiness · {view.readiness === 'approved' ? 'Approved' : view.readiness === 'revoked' ? 'Revoked' : 'Awaiting approval'}</Text>
        <Text style={ui.body}>Self-delivery · {view.available ? 'Available' : 'Paused'}</Text>
        {terms ? <>
          <Text style={ui.heading}>Delivery compensation</Text>
          {terms.minimumPaise !== null ? <Text style={ui.body}>Agreed food minimum · {amount(terms.minimumPaise)}</Text> : null}
          <Text style={ui.body}>Below minimum · {terms.payout ? amount(terms.payout.belowMinimumPaise) + ' per verified delivery' : 'Unavailable'}</Text>
          {terms.payout?.slabOverrides.map(slab =>
            <Text key={slab.deliverySettingId} style={ui.body}>Slab {slab.deliverySettingId} · {amount(slab.amountPaise)}</Text>)}
          <Text style={ui.body}>At or above minimum · {amount(terms.aboveMinimumPaise)} extra</Text>
          <Text style={ui.body}>{terms.fallback
            ? 'RotiHai Rider fallback is subject to coverage, funding and Rider acceptance.'
            : 'RotiHai Rider fallback is unavailable under these terms.'}</Text>
          {terms.fallback ? <Text style={ui.body}>Shortfall funding · {terms.fallback.sponsor.replaceAll('_', ' ')} · up to {amount(terms.fallback.maxShortfallPaise)}</Text> : null}
          {terms.fallback?.ceilingPaise != null ? <Text style={ui.body}>Rider fallback ceiling · {amount(terms.fallback.ceilingPaise)}</Text> : null}
        </> : null}
        {view.blockers.length ? <>
          <Text style={ui.heading}>Next actions</Text>
          {view.blockers.map(code => <Text key={code} style={ui.body}>{nextSteps[code] ?? code}</Text>)}
        </> : null}
      </KitchenCard>
      {agreement ? <KitchenCard>
        <Text style={ui.heading}>Agreement version {agreement.version}</Text>
        <Text style={ui.body}>Effective {date(agreement.effectiveAt)} IST</Text>
        <Text style={ui.body}>{agreement.acceptedAt ? 'Accepted ' + date(agreement.acceptedAt) + ' IST' : 'Acceptance needed'}</Text>
        <Text style={ui.heading}>Settlement terms</Text>
        <Text selectable style={ui.body}>{agreement.settlementTerms}</Text>
        <Text style={ui.body}>The customer’s delivery fee is billed separately.</Text>
        {view.configurationEnabled && !agreement.acceptedAt ? <>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: checked === agreement.digest }}
            onPress={() => setChecked(value => value === agreement.digest ? null : agreement.digest)} style={styles.check}>
            <Text style={ui.body}>{checked === agreement.digest ? '☑' : '☐'} I have read and accept this version of the delivery terms.</Text>
          </Pressable>
          <KitchenButton label="Accept delivery agreement" busy={busy} disabled={loading || checked !== agreement.digest}
            onPress={() => void send({ action: 'accept', agreementId: agreement.id, digest: agreement.digest, accepted: true })} />
        </> : null}
      </KitchenCard> : null}
      {view.configurationEnabled && (view.available || (agreement?.acceptedAt && view.readiness === 'approved')) ? <KitchenCard>
        <Text style={ui.heading}>Self-delivery availability</Text>
        <Text style={ui.body}>Kitchen timings and food preparation remain separate.</Text>
        <TextInput style={styles.check} accessibilityLabel="Reason for changing self-delivery availability" placeholder="Reason for this change"
          value={reason} onChangeText={setReason} maxLength={500} editable={!busy} />
        <KitchenButton label={view.available ? 'Pause self-delivery' : 'Resume self-delivery'} secondary busy={busy}
          disabled={loading || reason.trim().length < 8} onPress={() => void send({
            action: 'availability', available: !view.available, expectedEventId: view.availabilityEventId, reason,
          })} />
      </KitchenCard> : null}
    </> : null}
  </KitchenPage>;
}

const styles = StyleSheet.create({
  check: { minHeight: 44, padding: 8, borderRadius: 8, borderWidth: 1, borderColor: c.border, color: c.ink, justifyContent: 'center' },
});
