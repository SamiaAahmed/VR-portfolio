import { Routes, Route } from 'react-router-dom';
import VRJournal from './Pages/VRJournal/VRJournal';

export default function Routess() {
  return (
    <Routes>
      <Route path="/" element={<VRJournal />} />
      <Route path="/vr" element={<VRJournal />} />
    </Routes>
  );
}