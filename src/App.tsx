import { useEffect, useState } from "react";
import { Account } from "./Account";
import { Admin } from "./Admin";
import { API, useSession } from "./api";
import { Board } from "./Board";
import { ClassCode } from "./ClassCode";
import { Editor } from "./Editor";
import { Home } from "./Home";
import { Library } from "./Library";
import { ThemePicker } from "./ThemePicker";
import logo from "./logo-light.svg";

export function App() {
  const session = useSession();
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
          {API && (
            <>
              <a className="nav-link" href="#/library">المكتبة</a>
              <a className="nav-link" href="#/account">{session ? session.user.name : "دخول المعلم"}</a>
            </>
          )}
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
      ) : page === "c" && id ? (
        <ClassCode key={id} code={id} />
      ) : page === "library" ? (
        <Library />
      ) : page === "account" ? (
        <Account />
      ) : page === "admin" ? (
        <Admin />
      ) : (
        <Home />
      )}
    </>
  );
}
