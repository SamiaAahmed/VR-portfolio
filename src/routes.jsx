import { Routes, Route, Navigate } from "react-router-dom";
import Vr from "./Pages/Vr";

export default function Routess() {
  return (
    <Routes>
      <Route path="/vr" element={<Vr />} />
      <Route path="*" element={<Navigate to="/vr" replace />} />
    </Routes>
  );
}