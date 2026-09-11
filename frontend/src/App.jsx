import { BrowserRouter, Routes, Route } from "react-router-dom";

import Home from "./pages/Home";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Dashboard from "./pages/Dashboard";
import CreateProject from "./pages/CreateProject";
import MapEditor from "./pages/MapEditor";
import ViewProject from "./pages/ViewProject";
import RobotControl from "./pages/RobotControl";

function App() {
  return (
    <BrowserRouter>
      <Routes>

        <Route path="/" element={<Home />} />

        <Route path="/login" element={<Login />} />

        <Route path="/signup" element={<Signup />} />

        <Route path="/dashboard" element={<Dashboard />} />

        <Route path="/create" element={<CreateProject />} />

        <Route path="/map/:id" element={<MapEditor />} />

        <Route path="/view" element={<ViewProject />} />

        <Route path="/robot" element={<RobotControl />} />

      </Routes>
    </BrowserRouter>
  );
}

export default App;