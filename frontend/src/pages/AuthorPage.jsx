import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import api from "../api/client.js";
import Avatar from "../components/Avatar.jsx";
import Pagination from "../components/Pagination.jsx";
import PostCard, { CardSkeleton } from "../components/PostCard.jsx";
import { compact, fullName, useDocumentTitle } from "../hooks/index.js";

export default function AuthorPage() {
  const { username } = useParams();
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const author = data?.results?.[0]?.author;
  useDocumentTitle(author ? fullName(author) : `@${username}`);

  useEffect(() => { setPage(1); }, [username]);
  useEffect(() => {
    setData(null);
    api.get("/posts/", { params: { author: username, page } }).then(({ data }) => setData(data));
  }, [username, page]);

  if (data && data.count === 0) {
    return (
      <div className="container">
        <header className="profile-head">
          <h1>@{username}</h1>
          <p>No published stories yet.</p>
        </header>
      </div>
    );
  }

  const totalReads = data?.results.reduce((s, p) => s + p.views_count, 0) || 0;

  return (
    <div className="container">
      <header className="profile-head">
        {author ? <Avatar user={author} size={96} /> : <div className="skel" style={{ width: 96, height: 96, borderRadius: "50%" }} />}
        <div>
          <p className="eyebrow">{author?.role || "writer"}</p>
          <h1>{author ? fullName(author) : `@${username}`}</h1>
          {author?.bio && <p className="profile-head__bio">{author.bio}</p>}
          {data && <p className="profile-head__stats"><strong>{data.count}</strong> stories · <strong>{compact(totalReads)}</strong> reads on this page</p>}
        </div>
      </header>
      <div className="grid grid--3">
        {!data ? Array.from({ length: 3 }).map((_, i) => <CardSkeleton key={i} />) : data.results.map((p) => <PostCard key={p.id} post={p} />)}
      </div>
      {data && <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />}
    </div>
  );
}
