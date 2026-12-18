import type { PartnerDeliveryRevision, PartnerDeliveryState, PartnerManagedAction } from '../../core/api/partner.types';

export function canSubmitManagedAction(state: PartnerDeliveryState, action: PartnerManagedAction) {
  const allowed = state.allowedActions;
  switch (action.type) {
    case 'accept': return (action.deliveryRoute === 'review' ? allowed?.acceptFood :
      action.deliveryRoute === 'hotel' ? allowed?.acceptHotel : allowed?.acceptPlatform) === true;
    case 'reject': return allowed?.reject === true;
    case 'ready': return allowed?.ready === true;
    case 'confirm_hotel': return allowed?.confirmHotel === true;
    case 'request_platform': return allowed?.requestPlatform === true;
    case 'hotel_pickup': return allowed?.hotelPickup === true && state.commitmentReference === action.commitmentReference;
  }
}

export type ManagedIntent = PartnerDeliveryRevision & { actionKey: string };

export function managedIntent(previous: ManagedIntent | undefined, expectedRevision: number, action: PartnerManagedAction, makeId: () => string): ManagedIntent {
  const actionKey = JSON.stringify(action);
  return previous?.expectedRevision === expectedRevision && previous.actionKey === actionKey
    ? previous : { expectedRevision, actionKey, operationId: makeId() };
}

export function confirmationRemaining(state: PartnerDeliveryState, elapsedMs: number): number | null {
  if (state.route !== 'hotel_pending' || !state.confirmationDeadline || !state.serverNow) return null;
  const window = Date.parse(state.confirmationDeadline) - Date.parse(state.serverNow);
  return Number.isFinite(window) ? Math.max(0, Math.ceil((window - Math.max(0, elapsedMs)) / 1000)) : null;
}
