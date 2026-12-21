import { useEffect } from "react";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import Home from "./Pages/Home";
import About from "./Pages/About";
import Projects from "./Pages/Projects";
import ProjectDetail from "./Pages/ProjectDetail";
import Contact from "./Pages/Contact";
import Vr from "./Pages/Vr";
import NotFound from "./Pages/NotFound";
import Header from "./Components/Layout/Header";
import Footer from "./Components/Layout/Footer";
import Loader from "./Components/Layout/Loader";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

// The VR page is full screen, so the site header and footer are hidden there.
function Layout() {
  const { pathname } = useLocation();
  const isVr = pathname === "/vr";

  return (
    <>
      <ScrollToTop />
      {!isVr && <Header />}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<About />} />
        <Route path="/projects" element={<Projects />} />
        <Route path="/projects/:slug" element={<ProjectDetail />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/vr" element={<Vr />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      {!isVr && <Footer />}
    </>
  );
}

function Routess() {
  return (
    <BrowserRouter>
      <Loader />
      <Layout />
    </BrowserRouter>
  );
}

export default Routess;