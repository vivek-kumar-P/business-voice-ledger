import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import ComingSoon from "./pages/ComingSoon";
import Suppliers from "./pages/Suppliers";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Navigate to="/suppliers" replace />} />
          <Route path="purchases" element={<ComingSoon title="Purchases" />} />
          <Route path="sales" element={<ComingSoon title="Sales" />} />
          <Route path="expenses" element={<ComingSoon title="Expenses" />} />
          <Route path="suppliers" element={<Suppliers />} />
          <Route path="entries" element={<ComingSoon title="Entries" />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
