import { useEffect, useState } from "react";
import { Board } from "./Board";
import { Editor } from "./Editor";
import { Home } from "./Home";
import { ThemePicker } from "./ThemePicker";
import logo from "./logo-light.svg";

export function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const update = () => {
      setHash(location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  const [, page, id] = hash.split("/");

  return (
    <>
      <header className="top">
        <a href="#/">
          <img src={logo} alt="عين class" />
        </a>
        <div className="top-tools">
          <ThemePicker />
          <a className="top-link" href="https://ain-seen.marwanbarbood.com">لعبة عين سين</a>
        </div>
      </header>
      {page === "new" ? (
        <Editor key="new" />
      ) : page === "edit" && id ? (
        <Editor key={id} id={id} />
      ) : page === "play" && id ? (
        <Board key={id} id={id} />
      ) : (
        <Home />
      )}
    </>
  );
}
