"""python manage.py seed  — demo users, categories and ~20 posts with comments.

Demo logins (password for all: inkwell-demo-2025):
    admin   (admin)    editor  (editor)    ada / linus (author)    reader (reader)
"""
import random
from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from accounts.models import User
from blog.models import Category, Comment, Post, PostLike, Tag

PASSWORD = "inkwell-demo-2025"

CATEGORIES = [
    ("Engineering", "#E5482B", "Systems, code and the craft of building software."),
    ("Design", "#2F5D50", "Interfaces, type and the shape of things."),
    ("Culture", "#C8912A", "How teams work, and how they don't."),
    ("Data", "#3B5BA5", "Databases, queries and making numbers behave."),
    ("Essays", "#8A3B6E", "Longer thoughts, loosely held."),
]

POSTS = [
    ("The Quiet Art of the Database Index", "Data", ["postgres", "performance", "sql"],
     "Most slow pages are not slow because of Python. They are slow because of a missing index and a loop that asks the database the same question forty times."),
    ("Designing for the Second Read", "Design", ["typography", "ux"],
     "A page that works on the first glance and rewards the second is rarer than it should be. Here is how to build one."),
    ("N+1 Queries and How to Starve Them", "Engineering", ["django", "performance", "orm"],
     "select_related and prefetch_related are the two most valuable lines in a Django codebase. Let's see why."),
    ("Roles, Not Rules: A Practical Guide to RBAC", "Engineering", ["security", "django", "api"],
     "Access control gets messy when every endpoint invents its own logic. A small hierarchy of roles keeps it honest."),
    ("Why Your Team Needs a Style Guide for Words", "Culture", ["writing", "teams"],
     "Code has linters. Prose usually has nobody. A short, opinionated words guide fixes more than you'd expect."),
    ("Full-Text Search Without a Search Engine", "Data", ["postgres", "search"],
     "Before reaching for Elasticsearch, try the tsvector sitting quietly inside PostgreSQL. It's better than you think."),
    ("The Case for Boring Technology, Revisited", "Essays", ["architecture", "opinion"],
     "New tools are exciting. Old tools are understood. The trade is worth examining every few years."),
    ("Pagination Is a UX Decision", "Design", ["api", "ux", "performance"],
     "Page numbers, infinite scroll, cursors — each makes a promise to the reader. Pick the one you can keep."),
    ("A Field Guide to JWT Refresh Flows", "Engineering", ["security", "auth", "api"],
     "Short-lived access tokens, long-lived refresh tokens, and the queue of requests that waits politely in between."),
    ("Colour Systems That Survive Dark Mode", "Design", ["css", "design-systems"],
     "If your palette was designed on white, it will betray you at midnight. Build it with both in mind from day one."),
    ("Remote Teams and the Myth of Async Everything", "Culture", ["remote", "teams"],
     "Async is a tool, not a religion. Some decisions still need people in the same (virtual) room."),
    ("Reading EXPLAIN ANALYZE Without Fear", "Data", ["postgres", "sql", "performance"],
     "The query planner is trying to tell you something. Here's how to listen."),
    ("On Writing Things Down", "Essays", ["writing"],
     "Every team that writes things down moves faster than one that doesn't. The reasons are less obvious than they seem."),
    ("Building a Command Palette in React", "Engineering", ["react", "ux"],
     "Cmd+K has become the universal escape hatch. Building a good one is mostly about keyboard focus and patience."),
    ("Margins, Measure and Mercy", "Design", ["typography"],
     "Sixty-five characters a line. Generous margins. Your readers' eyes will thank you even if they never notice."),
    ("Caching: The Second Hardest Problem", "Engineering", ["performance", "architecture"],
     "Invalidation is hard because it forces you to be honest about where your data really lives."),
    ("What Moderation Teaches You About Community", "Culture", ["community"],
     "The comments section is a garden. Untended, it becomes something else."),
    ("Indexes You Should Not Create", "Data", ["postgres", "performance"],
     "Every index speeds up a read and slows down a write. Here are the ones that cost more than they give."),
    ("Small Software, Long Lives", "Essays", ["opinion", "architecture"],
     "The programs that last are often the ones that did less, and did it clearly."),
    ("Microinteractions That Earn Their Keep", "Design", ["ux", "animation"],
     "A like button that bounces is delightful once. Make sure it still feels right the hundredth time."),
]

PARAGRAPHS = [
    "It starts, as these things usually do, with a page that feels a little slow. Nobody files a bug. People just stop waiting for it, and the metrics quietly drift.",
    "The fix is rarely clever. It is almost always a matter of asking fewer, better questions — of the database, of the network, and of ourselves.",
    "There is a temptation to reach for a new tool. Resist it for a week. Most of the time the tool you already have can do the job if you read its manual properly.",
    "Good systems are legible. You can look at them and understand, roughly, what they will do under load, under failure, and under a confused new teammate.",
    "We measured before and after. The difference was not subtle: from hundreds of queries per request to a handful, and from seconds to milliseconds.",
    "None of this is glamorous. That's the point. The glamorous parts of software are the ones users see; the boring parts are the ones that let them keep seeing it.",
]


def make_body(lede, title, tags):
    paras = random.sample(PARAGRAPHS, 4)
    return f"""{lede}

{paras[0]}

## Where it begins

{paras[1]}

> The best code is the code you understand at 2 a.m.

{paras[2]}

## What we changed

- Measured first, guessed second
- Removed the work nobody needed
- Made the remaining work visible

```python
# a small example
posts = Post.objects.select_related("author").prefetch_related("tags")
```

{paras[3]}

## What we learned

Topics touched on here: {", ".join(f"**{t}**" for t in tags)}. If *{title.lower()}* sounds like your week, you are in good company.
"""


COMMENTS = [
    "This is exactly the problem we hit last month. Bookmarking.",
    "Great write-up — the section on measuring first is underrated.",
    "I'd push back a little on the conclusion, but the examples are excellent.",
    "Sharing this with my team tomorrow.",
    "Clear, calm and useful. More of this please.",
    "Any chance of a follow-up with benchmarks?",
]


class Command(BaseCommand):
    help = "Seed demo data (idempotent: wipes existing posts/comments first)."

    def add_arguments(self, parser):
        parser.add_argument("--if-empty", action="store_true", help="Only seed when there are no posts yet")

    @transaction.atomic
    def handle(self, *args, **opts):
        if opts["if_empty"] and Post.objects.exists():
            self.stdout.write("Posts already exist — skipping seed.")
            return
        random.seed(7)
        Comment.objects.all().delete()
        PostLike.objects.all().delete()
        Post.objects.all().delete()

        def user(username, role, first, last, bio):
            u, _ = User.objects.get_or_create(username=username, defaults={"email": f"{username}@inkwell.dev"})
            u.role, u.first_name, u.last_name, u.bio = role, first, last, bio
            u.avatar_url = f"https://api.dicebear.com/9.x/notionists/svg?seed={username}"
            if role == User.Role.ADMIN:
                u.is_superuser = u.is_staff = True
            u.set_password(PASSWORD)
            u.save()
            return u

        admin = user("admin", User.Role.ADMIN, "Ines", "Moreau", "Keeps the lights on.")
        editor = user("editor", User.Role.EDITOR, "Theo", "Hart", "Edits with a red pen and a kind heart.")
        ada = user("ada", User.Role.AUTHOR, "Ada", "Quill", "Writes about databases and the people who tame them.")
        linus = user("linus", User.Role.AUTHOR, "Linus", "Park", "Designer who codes. Occasionally the other way round.")
        reader = user("reader", User.Role.READER, "Rae", "Lin", "Here for the essays.")
        authors = [ada, linus, editor]
        commenters = [reader, ada, linus, editor, admin]

        cats = {}
        for name, color, desc in CATEGORIES:
            c, _ = Category.objects.update_or_create(name=name, defaults={"color": color, "description": desc})
            cats[name] = c

        now = timezone.now()
        for i, (title, cat, tags, lede) in enumerate(POSTS):
            status = Post.Status.DRAFT if i in (17, 19) else Post.Status.PUBLISHED
            post = Post.objects.create(
                author=authors[i % len(authors)],
                title=title,
                excerpt=lede,
                body=make_body(lede, title, tags),
                cover_image=f"https://picsum.photos/seed/inkwell{i}/1400/900",
                category=cats[cat],
                status=status,
                featured=i in (0, 3, 9),
                views_count=random.randint(40, 4200),
            )
            if status == Post.Status.PUBLISHED:
                Post.objects.filter(pk=post.pk).update(published_at=now - timedelta(days=i * 2 + random.randint(0, 1)))
            post.tags.set([Tag.objects.get_or_create(name=t)[0] for t in tags])

            if status == Post.Status.PUBLISHED:
                for u in random.sample(commenters, random.randint(1, 4)):
                    PostLike.objects.get_or_create(post=post, user=u)
                for _ in range(random.randint(0, 4)):
                    c = Comment.objects.create(post=post, author=random.choice(commenters), body=random.choice(COMMENTS))
                    if random.random() < 0.4:
                        Comment.objects.create(post=post, author=random.choice(commenters), parent=c,
                                               body="Agreed — and the code sample helps a lot.")

        self.stdout.write(self.style.SUCCESS(
            f"Seeded {Post.objects.count()} posts, {Comment.objects.count()} comments. "
            f"Log in as admin / editor / ada / reader with password '{PASSWORD}'."
        ))
