export function kitchenTap(data: Record<string, unknown>, chefId?: string) {
  return Boolean(chefId && data.chefId === chefId && typeof data.orderId === 'string' && data.orderId.trim());
}

export function kitchenNotification(data: Record<string, unknown>, chefId?: string) {
  if (!chefId || data.chefId !== chefId) return null;
  const orderId = typeof data.orderId === 'string' && data.orderId.trim() ? data.orderId : undefined;
  const eventId = typeof data.eventId === 'string' && data.eventId.trim() ? data.eventId : undefined;
  if (!orderId && !eventId) return null;
  return {orderId, eventId};
}

const incomingListeners = new Set<(orderId: string, expiresAt: number) => void>();
export function subscribeIncomingKitchenPush(listener: (orderId: string, expiresAt: number) => void) {
  incomingListeners.add(listener);
  return () => { incomingListeners.delete(listener); };
}

export function requestKitchenAlarmCheck(data: Record<string, unknown>) {
  const expiresAt = typeof data.expiresAt === 'string' ? Date.parse(data.expiresAt) : NaN;
  if (data.kind !== 'incoming_order' || !(expiresAt > Date.now()) || typeof data.orderId !== 'string' || !data.orderId) return;
  for (const listener of incomingListeners) listener(data.orderId, expiresAt);
}
