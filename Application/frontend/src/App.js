import "./App.css";
import Dashboard from "./Dashboard/Dashboard";
import { useEffect } from "react";
import { Routes, Route } from "react-router-dom";
import Explore from "./Dashboard/Explore";
import Favourites from "./Dashboard/Favourites";
import Nearby from "./Dashboard/Nearby";
import Play from "./Dashboard/Play";
import Continent from "./pages/Continent";
import Sites from "./pages/Sites";
import SitesList from "./pages/SitesList";
import Chatbot from "./component/Chatbot";
import Themes from "./pages/Themes";
import Trail from "./pages/Trail";
import Research from "./pages/Research";
import ContributeHub from "./pages/ContributeHub";
import ProposeSite from "./pages/ProposeSite";
import ImproveSite from "./pages/ImproveSite";
import ContributionQueue from "./pages/ContributionQueue";
import ReviewSubmissions from "./pages/ReviewSubmissions";
import ContributionsGallery from "./pages/ContributionsGallery";
import ContributionSite from "./pages/ContributionSite";

function App() {
  useEffect(() => {
    const blockRightClick = (e) => {
      e.preventDefault();
      console.log("Right click blocked!");
    };

    document.addEventListener("contextmenu", blockRightClick);

    return () => {
      document.removeEventListener("contextmenu", blockRightClick);
    };
  }, []);

  return (
    <div className="App">
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/Explore" element={<Explore />} />
        <Route path="/Favourites" element={<Favourites />} />
        <Route path="/Nearby" element={<Nearby />} />
        <Route path="/Play" element={<Play />} />
        <Route path="/Trail" element={<Trail />} />
        <Route path="/Research" element={<Research />} />
        <Route path="/continent/:name" element={<Continent />} />
        <Route path="/sites/:name" element={<Sites />} />
        <Route path="/sites-list" element={<SitesList />} />
        <Route path="/themes" element={<Themes />}></Route>
        <Route path="/contribute" element={<ContributeHub />} />
        <Route path="/contribute/propose" element={<ProposeSite />} />
        <Route path="/contribute/improve" element={<ImproveSite />} />
        <Route path="/contribute/queue" element={<ContributionQueue />} />
        <Route path="/contribute/review" element={<ReviewSubmissions />} />
        <Route path="/contributions" element={<ContributionsGallery />} />
        <Route path="/contributions/:id" element={<ContributionSite />} />
      </Routes>

      <Chatbot />
    </div>
  );
}

export default App;
