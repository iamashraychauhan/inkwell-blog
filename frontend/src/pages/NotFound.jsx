import { Link } from "react-router-dom";
import { useDocumentTitle } from "../hooks/index.js";

export default function NotFound({ forbidden = false }) {
  useDocumentTitle(forbidden ? "Not allowed" : "Not found");
  return (
    <div className="container notfound">
      <div className="notfound__code">{forbidden ? "403" : "404"}</div>
      <h1>{forbidden ? "This room is for staff." : "This page was never written."}</h1>
      <p>{forbidden
        ? "Your role doesn’t include access here. If you think it should, ask an admin to upgrade you."
        : "Or perhaps it was, and an editor struck it out. Either way, there’s nothing here."}</p>
      <Link to="/" className="btn btn--ink">Back to the front page</Link>
    </div>
  );
}
