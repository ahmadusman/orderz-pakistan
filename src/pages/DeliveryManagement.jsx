import { Navigate } from 'react-router-dom';

// The Delivery Management screen now lives as the "Delivery board" view of
// the consolidated Orders screen. This route is kept (plan-gated exactly as
// before, via the ModuleGate in App.jsx) so old bookmarks, the sidebar's old
// references and the Staff Management link land on the board instead of 404.
export default function DeliveryManagement() {
  return <Navigate to="/OrderManagement?view=board" replace />;
}