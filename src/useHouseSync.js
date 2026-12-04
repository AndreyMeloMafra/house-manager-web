import { useEffect, useState } from 'react';
import { loadHouse, loadHouses } from './houses.js';

export function useHouseSync(houseId, enabled, receive, onExpired, onUnavailable, onDeleted, onResync, invalidateMembers, userId, onAccessRevoked, invalidateShopping, invalidateTasks, invalidateFinance, invalidateIncome, invalidateMaintenance, invalidateCalendar, invalidateMeals) {
  const [warning, setWarning] = useState('');

  useEffect(() => {
    setWarning('');
    if (!enabled) return;
    let socket;
    let reconnect;
    let refreshRequest;
    let disposed = false;
    let lastEventId;
    let listRequest;

    async function refresh() {
      refreshRequest?.abort();
      const request = new AbortController();
      refreshRequest = request;
      try {
        const house = await loadHouse(houseId, request.signal);
        if (request.signal.aborted) return;
        if (house === null) onExpired();
        else {
          receive(house);
        setWarning('');
        }
      } catch (error) {
        if (!request.signal.aborted) {
          if (error.status === 403 || error.status === 404) onUnavailable(error.message);
        setWarning('A sincronização foi interrompida. Os dados podem estar desatualizados.');
        }
      }
    }

    function connect() {
      socket = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
      socket.onopen = () => {
        if (houseId) socket.send(JSON.stringify({ type: 'subscribe', houseId }));
        listRequest?.abort();
        const resync = new AbortController();
        listRequest = resync;
        loadHouses(resync.signal).then(houses => {
          if (resync.signal.aborted) return;
          if (houses === null) onExpired();
          else {
            onResync(houses);
            setWarning('');
          }
        }).catch(() => {
          if (!resync.signal.aborted) setWarning('Não foi possível atualizar a lista de casas.');
        });
      };
      socket.onmessage = ({ data }) => {
        const event = JSON.parse(data);
        if (event.eventType === 'house.deleted' && event.eventId !== lastEventId) {
          lastEventId = event.eventId;
          listRequest?.abort();
          if (event.houseId === houseId) refreshRequest?.abort();
          onDeleted(event.houseId);
        } else if (event.eventType === 'house.member.removed' && event.resourceId === userId) {
          if (event.eventId === lastEventId) return;
          lastEventId = event.eventId;
          listRequest?.abort();
          if (event.houseId === houseId) refreshRequest?.abort();
          onAccessRevoked(event.houseId);
        } else if (event.type === 'error' && houseId) {
          void refresh();
        } else if (event.houseId === houseId && event.type === 'subscribed') {
          invalidateShopping();
          invalidateTasks();
          invalidateFinance();
          invalidateMaintenance();
          invalidateCalendar();
          invalidateMeals();
          invalidateMembers();
          void refresh();
        } else if (event.houseId === houseId && event.type === 'invalidate' && event.eventId !== lastEventId) {
          lastEventId = event.eventId;
          if (event.eventType === 'house.member.role_changed' || event.eventType === 'house.member.removed') {
            invalidateMembers();
          }
          if (['shopping.item.created', 'shopping.item.updated', 'shopping.item.replenished', 'shopping.item.deleted'].includes(event.eventType)) {
            invalidateShopping();
          }
          if (event.eventType === 'task.created' || event.eventType === 'task.updated') invalidateTasks();
          if (event.eventType === 'finance.expenses.changed') invalidateFinance();
          if (event.eventType === 'finance.income.changed' && /^\d{4}-\d{2}$/.test(event.month)) invalidateIncome(event.month);
          if (event.eventType === 'meal.plan.changed') invalidateMeals();
          if (event.eventType === 'calendar.events.changed') invalidateCalendar();
          if (['maintenance.case.created', 'maintenance.case.updated'].includes(event.eventType)) invalidateMaintenance();
          if (event.eventType === 'house.updated' || event.eventType === 'house.member.role_changed') void refresh();
        }
      };
      socket.onclose = () => {
        if (disposed) return;
        setWarning('A sincronização foi interrompida. Os dados podem estar desatualizados.');
        reconnect = setTimeout(connect, 3000);
      };
    }

    connect();
    const heartbeat = setInterval(() => {
      if (socket?.readyState === WebSocket.OPEN) socket.send('ping');
    }, 30000);
    return () => {
      disposed = true;
      clearInterval(heartbeat);
      clearTimeout(reconnect);
      refreshRequest?.abort();
      listRequest?.abort();
      socket?.close();
    };
  }, [houseId, enabled, receive, onExpired, onUnavailable, onDeleted, onResync, invalidateMembers, userId, onAccessRevoked, invalidateShopping, invalidateTasks, invalidateFinance, invalidateIncome, invalidateMaintenance, invalidateCalendar, invalidateMeals]);

  return warning;
}
