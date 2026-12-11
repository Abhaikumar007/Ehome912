import html
import json
import re
from pathlib import Path

CODE_TEST_DIR = Path(__file__).resolve().parent
STUDY_DIR = CODE_TEST_DIR / "study-materials"
OCRIA_DIR = Path(r"C:\Users\madhu\ocria-project")
MANIFEST_PATH = OCRIA_DIR / "downloads_class_6_to_9_manifest.json"
GDRIVE_MAP_PATH = STUDY_DIR / "gdrive_class6_to_9_files_map.json"

SUBJECT_META = {
    "Mathematics": {"slug": "maths", "icon": "fa-calculator", "css_cls": "maths"},
    "Basic Science / Science": {"slug": "basic-science", "icon": "fa-flask-vial", "css_cls": "science"},
    "Physics": {"slug": "physics", "icon": "fa-magnet", "css_cls": "science"},
    "Chemistry": {"slug": "chemistry", "icon": "fa-flask", "css_cls": "science"},
    "Biology": {"slug": "biology", "icon": "fa-dna", "css_cls": "science"},
    "Social Science": {"slug": "social", "icon": "fa-globe-asia", "css_cls": "social"},
    "English": {"slug": "english", "icon": "fa-book-open", "css_cls": "english"},
    "Malayalam": {"slug": "malayalam", "icon": "fa-feather-pointed", "css_cls": "malayalam1"},
    "Hindi": {"slug": "hindi", "icon": "fa-language", "css_cls": "hindi"},
    "Arabic": {"slug": "arabic", "icon": "fa-moon", "css_cls": "arabic"},
    "Sanskrit": {"slug": "sanskrit", "icon": "fa-om", "css_cls": "sanskrit"},
    "Urdu": {"slug": "urdu", "icon": "fa-star-and-crescent", "css_cls": "urdu"},
    "General / All Subjects": {"slug": "general", "icon": "fa-folder-open", "css_cls": "art-health-we"},
}

TERM_ORDER = [
    ("first_term", "First Term (Onam Exam)", "fa-sun"),
    ("second_term", "Second Term (Christmas Exam)", "fa-snowflake"),
    ("annual", "Annual / Final Exam", "fa-graduation-cap"),
    ("other", "Model & Other Papers", "fa-file-lines"),
]

STOPWORDS = {
    "kerala", "std", "class", "standard", "exam", "examination", "question", "questions",
    "paper", "papers", "qp", "answer", "answers", "key", "keys", "pdf", "model",
    "first", "second", "third", "term", "onam", "christmas", "annual", "final",
    "march", "december", "august", "medium", "english", "malayalam", "em", "mm",
    "6", "7", "8", "9", "6th", "7th", "8th", "9th", "vi", "vii", "viii", "ix",
}


def detect_term(text: str) -> str:
    low = text.lower()
    if any(k in low for k in ["first term", "1st term", "onam", "quarterly"]):
        return "first_term"
    if any(k in low for k in ["second term", "2nd term", "christmas", "half yearly", "half-yearly"]):
        return "second_term"
    if any(k in low for k in ["annual", "final exam", "third term", "3rd term", "march"]):
        return "annual"
    return "other"


def detect_year(text: str) -> int:
    years = [int(y) for y in re.findall(r"\b(20[12]\d)\b", text)]
    return max(years) if years else 0


def detect_medium(text: str) -> str:
    low = text.lower()
    if "english medium" in low or re.search(r"\b(?:em|eng\s*med)\b", low):
        return "English Medium"
    if "malayalam medium" in low or re.search(r"\b(?:mm|mal\s*med)\b", low):
        return "Malayalam Medium"
    return ""


def detect_paper_part(text: str) -> str:
    low = text.lower()
    if "kerala padavali" in low or re.search(r"\b(?:paper\s*1|paper\s*i|malayalam\s*1|malayalam\s*i)\b", low):
        return "1"
    if "adisthana padavali" in low or re.search(r"\b(?:paper\s*2|paper\s*ii|malayalam\s*2|malayalam\s*ii)\b", low):
        return "2"
    return ""


def detect_set_id(text: str) -> str:
    m = re.search(r"\bset\s*[-:]?\s*([a-d1-4])\b", text, re.I)
    return m.group(1).lower() if m else ""


def title_tokens(text: str) -> set[str]:
    words = re.findall(r"[a-z0-9]+", text.lower())
    return {w for w in words if w not in STOPWORDS and len(w) > 1}


def pair_items(items: list[dict]) -> list[dict]:
    """Pair Question Papers with their matching Answer Key(s) into combined entries."""
    enriched = []
    for it in items:
        combined = f"{it['title']} {it['thread_title']}"
        enriched.append({
            **it,
            "term": detect_term(combined),
            "year": detect_year(combined),
            "medium": detect_medium(it["title"]),
            "part": detect_paper_part(it["title"]),
            "set_id": detect_set_id(it["title"]),
            "tokens": title_tokens(it["title"]),
        })

    qps = [x for x in enriched if x["type"] == "question_paper"]
    aks = [x for x in enriched if x["type"] == "answer_key"]

    qp_entries = [{
        "title": re.sub(r"\.pdf$", "", qp["title"], flags=re.I),
        "thread_title": qp["thread_title"],
        "thread_url": qp["thread_url"],
        "term": qp["term"],
        "year": qp["year"],
        "medium": qp["medium"],
        "part": qp["part"],
        "set_id": qp["set_id"],
        "tokens": qp["tokens"],
        "qp_url": qp["drive_url"],
        "keys": [],
    } for qp in qps]

    standalone_aks = []

    for ak in aks:
        # Prefer same thread_url; fallback to same (term, year) if no QP in same thread
        candidates = [q for q in qp_entries if q["thread_url"] == ak["thread_url"]]
        same_thread = True
        if not candidates and ak["year"]:
            candidates = [q for q in qp_entries if q["term"] == ak["term"] and q["year"] == ak["year"]]
            same_thread = False

        scored = []
        for q in candidates:
            if ak["part"] and q["part"] and ak["part"] != q["part"]:
                continue
            if ak["set_id"] and q["set_id"] and ak["set_id"] != q["set_id"]:
                continue
            if ak["medium"] and q["medium"] and ak["medium"] != q["medium"]:
                continue

            score = 10 if same_thread else 2
            if ak["medium"] and q["medium"] and ak["medium"] == q["medium"]:
                score += 10
            elif not ak["medium"] and q["medium"]:
                score += 4
            if ak["part"] and q["part"] and ak["part"] == q["part"]:
                score += 6
            if ak["set_id"] and q["set_id"] and ak["set_id"] == q["set_id"]:
                score += 6
            score += len(ak["tokens"] & q["tokens"])
            scored.append((score, q))

        if not scored:
            standalone_aks.append({
                "title": re.sub(r"\.pdf$", "", ak["title"], flags=re.I),
                "thread_title": ak["thread_title"],
                "thread_url": ak["thread_url"],
                "term": ak["term"],
                "year": ak["year"],
                "medium": ak["medium"],
                "qp_url": None,
                "keys": [{"title": re.sub(r"\.pdf$", "", ak["title"], flags=re.I), "url": ak["drive_url"]}],
            })
            continue

        scored.sort(key=lambda x: -x[0])
        best_score = scored[0][0]
        # If AK has no medium specified and is in the same thread, attach to all QPs tied at best_score
        # (so a single combined Answer Key attaches to both EM and MM QPs in that thread).
        if same_thread and not ak["medium"]:
            for sc, q in scored:
                if sc == best_score:
                    q["keys"].append({"title": re.sub(r"\.pdf$", "", ak["title"], flags=re.I), "url": ak["drive_url"]})
        else:
            scored[0][1]["keys"].append({"title": re.sub(r"\.pdf$", "", ak["title"], flags=re.I), "url": ak["drive_url"]})

    return qp_entries + standalone_aks


def render_subject_page(cls_num: int, subj_name: str, meta: dict, raw_items: list[dict]) -> tuple[str, int, int]:
    icon = meta["icon"]
    combined_entries = pair_items(raw_items)
    paired_count = sum(1 for e in combined_entries if e["qp_url"] and e["keys"])
    total_cards = len(combined_entries)

    grouped = {k: [] for k, _, _ in TERM_ORDER}
    for e in combined_entries:
        grouped[e["term"]].append(e)

    for term_key in grouped:
        grouped[term_key].sort(key=lambda x: (
            -x["year"],
            0 if (x["qp_url"] and x["keys"]) else (1 if x["qp_url"] else 2),
            x["title"].lower(),
        ))

    nav_pills_html = []
    sections_html = []

    for term_key, term_label, term_icon in TERM_ORDER:
        term_items = grouped[term_key]
        if not term_items:
            continue
        nav_pills_html.append(
            f'<a href="#sec-{term_key}" class="section-nav-pill">'
            f'<i class="fa-solid {term_icon}"></i> {html.escape(term_label)} ({len(term_items)})</a>'
        )
        cards = []
        for it in term_items:
            has_qp = bool(it["qp_url"])
            has_keys = bool(it["keys"])
            if has_qp and has_keys:
                card_kind = "paired"
                status_badge = '<span class="meta-pill badge-paired"><i class="fa-solid fa-check-double"></i> QP + Answer Key</span>'
            elif has_qp:
                card_kind = "qp_only"
                status_badge = '<span class="meta-pill badge-qp">Question Paper</span>'
            else:
                card_kind = "key_only"
                status_badge = '<span class="meta-pill badge-key">Answer Key</span>'

            year_badge = f'<span class="meta-pill year-pill">{it["year"]}</span>' if it["year"] else ""
            med_badge = f'<span class="meta-pill med-pill">{html.escape(it["medium"])}</span>' if it["medium"] else ""

            btns = []
            if has_qp:
                btns.append(
                    f'<a href="{html.escape(it["qp_url"])}" target="_blank" rel="noopener noreferrer" class="drive-btn btn-qp">'
                    f'<i class="fa-solid fa-file-pdf"></i> Question Paper</a>'
                )
            if len(it["keys"]) == 1:
                btns.append(
                    f'<a href="{html.escape(it["keys"][0]["url"])}" target="_blank" rel="noopener noreferrer" class="drive-btn btn-key" title="{html.escape(it["keys"][0]["title"])}">'
                    f'<i class="fa-solid fa-key"></i> Answer Key</a>'
                )
            elif len(it["keys"]) > 1:
                for idx, k in enumerate(it["keys"], 1):
                    btns.append(
                        f'<a href="{html.escape(k["url"])}" target="_blank" rel="noopener noreferrer" class="drive-btn btn-key" title="{html.escape(k["title"])}">'
                        f'<i class="fa-solid fa-key"></i> Key {idx}</a>'
                    )

            keys_text = " ".join(k["title"] for k in it["keys"])
            search_blob = html.escape(f"{it['title']} {it['thread_title']} {keys_text} {it['year']} {it['medium']}".lower())
            cards.append(f"""
                <div class="paper-card" data-kind="{card_kind}" data-search="{search_blob}">
                    <div class="card-badges">
                        {status_badge}
                        {year_badge}
                        {med_badge}
                    </div>
                    <h3 class="card-title">{html.escape(it['title'])}</h3>
                    <p class="card-thread">{html.escape(it['thread_title'])}</p>
                    <div class="card-actions">
                        {''.join(btns)}
                    </div>
                </div>""")

        sections_html.append(f"""
        <section id="sec-{term_key}" class="exam-section">
            <div class="section-title-bar">
                <div class="title-group">
                    <i class="fa-solid {term_icon}" style="color: var(--primary-blue); font-size: 1.3rem;"></i>
                    <h2>{html.escape(term_label)}</h2>
                </div>
                <span class="badge-count">{len(term_items)} items</span>
            </div>
            <div class="cards-grid">
                {''.join(cards)}
            </div>
        </section>""")

    qp_only_count = sum(1 for e in combined_entries if e["qp_url"] and not e["keys"])
    page_html = f"""<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{html.escape(subj_name)} - Class {cls_num} Question Papers &amp; Keys | EduHome</title>
    <meta name="description" content="Download Kerala State Board Class {cls_num} {html.escape(subj_name)} Previous Year Question Papers with paired Answer Keys on Google Drive.">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css" crossorigin="anonymous" referrerpolicy="no-referrer" />
    <link rel="stylesheet" href="../styles.css">
    <style>
        :root {{
            --primary-blue: #005a87;
            --secondary-blue: #0077cc;
            --card-bg: #ffffff;
            --border-color: #e2e8f0;
            --text-dark: #1e293b;
            --text-muted: #64748b;
            --btn-qp: #0284c7;
            --btn-qp-hover: #0369a1;
            --btn-key: #16a34a;
            --btn-key-hover: #15803d;
        }}
        body {{ font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background: #f8fafc; color: var(--text-dark); margin: 0; padding-bottom: 50px; line-height: 1.5; }}
        .subject-header {{ background: linear-gradient(135deg, #005a87 0%, #003b59 100%); color: #fff; padding: 2.2rem 1rem 1.8rem; text-align: center; margin-bottom: 20px; }}
        .subject-header h1 {{ margin: 8px 0 6px; font-size: 2.1rem; font-weight: 700; }}
        .subject-header p {{ margin: 0; font-size: 1rem; opacity: 0.92; }}
        .container {{ max-width: 1160px; margin: 0 auto; padding: 0 16px; }}
        .breadcrumbs {{ margin: -5px auto 15px; font-size: 0.9rem; color: var(--text-muted); }}
        .breadcrumbs a {{ color: var(--primary-blue); text-decoration: none; }}
        .breadcrumbs a:hover {{ text-decoration: underline; }}
        .back-btn-box {{ margin-bottom: 18px; display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between; }}
        .back-btn {{ display: inline-flex; align-items: center; gap: 8px; padding: 8px 14px; background: #e2e8f0; color: #1e293b; border-radius: 6px; text-decoration: none; font-weight: 600; font-size: 0.9rem; }}
        .back-btn:hover {{ background: #cbd5e1; }}
        .filter-pills {{ display: flex; gap: 8px; flex-wrap: wrap; }}
        .filter-btn {{ padding: 7px 14px; border-radius: 20px; border: 1px solid var(--border-color); background: #fff; color: var(--text-dark); font-weight: 600; font-size: 0.85rem; cursor: pointer; }}
        .filter-btn.active {{ background: var(--primary-blue); color: #fff; border-color: var(--primary-blue); }}
        .section-nav-pills {{ display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 20px; }}
        .section-nav-pill {{ display: inline-flex; align-items: center; gap: 8px; padding: 8px 16px; background: #fff; border: 1px solid var(--border-color); border-radius: 30px; color: var(--text-dark); text-decoration: none; font-weight: 600; font-size: 0.88rem; box-shadow: 0 1px 3px rgba(0,0,0,0.05); }}
        .section-nav-pill:hover {{ background: var(--primary-blue); color: #fff; border-color: var(--primary-blue); }}
        .search-box-wrapper {{ position: relative; margin-bottom: 28px; }}
        .search-input {{ width: 100%; padding: 13px 18px 13px 44px; font-size: 1rem; border: 1px solid var(--border-color); border-radius: 10px; background: #fff; box-shadow: 0 2px 6px rgba(0,0,0,0.04); box-sizing: border-box; }}
        .search-input:focus {{ outline: none; border-color: var(--secondary-blue); box-shadow: 0 0 0 3px rgba(0, 119, 204, 0.15); }}
        .search-icon {{ position: absolute; left: 16px; top: 50%; transform: translateY(-50%); color: #94a3b8; }}
        .exam-section {{ margin-bottom: 40px; scroll-margin-top: 20px; }}
        .section-title-bar {{ display: flex; align-items: center; justify-content: space-between; padding-bottom: 10px; border-bottom: 2px solid #cbd5e1; margin-bottom: 18px; }}
        .section-title-bar .title-group {{ display: flex; align-items: center; gap: 10px; }}
        .section-title-bar h2 {{ font-size: 1.35rem; font-weight: 700; color: var(--primary-blue); margin: 0; }}
        .badge-count {{ background: #e2e8f0; color: #475569; font-size: 0.84rem; padding: 3px 10px; border-radius: 12px; font-weight: 600; }}
        .cards-grid {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 18px; }}
        .paper-card {{ background: var(--card-bg); border: 1px solid var(--border-color); border-radius: 10px; padding: 16px; display: flex; flex-direction: column; gap: 10px; box-shadow: 0 2px 4px rgba(0,0,0,0.03); transition: transform 0.15s ease, box-shadow 0.15s ease; }}
        .paper-card:hover {{ transform: translateY(-2px); box-shadow: 0 6px 14px rgba(0,0,0,0.07); }}
        .card-badges {{ display: flex; flex-wrap: wrap; gap: 6px; }}
        .meta-pill {{ font-size: 0.75rem; font-weight: 700; padding: 3px 9px; border-radius: 999px; display: inline-flex; align-items: center; gap: 4px; }}
        .badge-paired {{ background: #ede9fe; color: #6d28d9; }}
        .badge-qp {{ background: #e0f2fe; color: #0369a1; }}
        .badge-key {{ background: #dcfce7; color: #15803d; }}
        .year-pill {{ background: #f1f5f9; color: #334155; }}
        .med-pill {{ background: #fef3c7; color: #92400e; }}
        .card-title {{ margin: 0; font-size: 1rem; font-weight: 600; color: var(--text-dark); word-break: break-word; }}
        .card-thread {{ margin: 0; font-size: 0.82rem; color: var(--text-muted); flex-grow: 1; }}
        .card-actions {{ display: flex; flex-wrap: wrap; gap: 8px; margin-top: 4px; }}
        .drive-btn {{ flex: 1 1 auto; display: inline-flex; align-items: center; justify-content: center; gap: 7px; padding: 9px 12px; border-radius: 7px; color: #fff; text-decoration: none; font-weight: 600; font-size: 0.88rem; transition: background 0.15s ease; white-space: nowrap; }}
        .btn-qp {{ background: var(--btn-qp); }}
        .btn-qp:hover {{ background: var(--btn-qp-hover); }}
        .btn-key {{ background: var(--btn-key); }}
        .btn-key:hover {{ background: var(--btn-key-hover); }}
        footer {{ text-align: center; margin-top: 40px; color: var(--text-muted); font-size: 0.9rem; }}
    </style>
</head>
<body>
    <header class="subject-header">
        <i class="fa-solid {icon} fa-2x"></i>
        <h1>Class {cls_num} - {html.escape(subj_name)}</h1>
        <p>Kerala State Board &bull; {total_cards} Papers ({paired_count} with Answer Keys)</p>
    </header>
    <div class="container">
        <nav class="breadcrumbs">
            <a href="../index.html">Home</a> &gt;
            <a href="../kerala-state.html">Kerala State Board</a> &gt;
            <a href="kerala-state-class{cls_num}.html">Class {cls_num}</a> &gt;
            {html.escape(subj_name)}
        </nav>
        <div class="back-btn-box">
            <a href="kerala-state-class{cls_num}.html" class="back-btn"><i class="fa-solid fa-arrow-left"></i> Back to Class {cls_num} Subjects</a>
            <div class="filter-pills">
                <button class="filter-btn active" data-filter="all">All ({total_cards})</button>
                <button class="filter-btn" data-filter="paired">With Answer Key ({paired_count})</button>
                <button class="filter-btn" data-filter="qp_only">Question Paper Only ({qp_only_count})</button>
            </div>
        </div>
        <div class="section-nav-pills">
            {''.join(nav_pills_html)}
        </div>
        <div class="search-box-wrapper">
            <i class="fa-solid fa-magnifying-glass search-icon"></i>
            <input type="text" id="paperSearch" class="search-input" placeholder="Search Class {cls_num} {html.escape(subj_name)} papers by year, exam, or medium...">
        </div>
        {''.join(sections_html)}
    </div>
    <footer>
        <p>&copy; 2026 EduHome | Kerala State Board Class {cls_num} PYQs &amp; Answer Keys</p>
    </footer>
    <script>
        (function() {{
            const searchInput = document.getElementById('paperSearch');
            const filterBtns = document.querySelectorAll('.filter-btn');
            const cards = document.querySelectorAll('.paper-card');
            const sections = document.querySelectorAll('.exam-section');
            let activeKind = 'all';

            function applyFilters() {{
                const q = searchInput.value.trim().toLowerCase();
                cards.forEach(card => {{
                    const matchesKind = activeKind === 'all' || card.dataset.kind === activeKind;
                    const matchesText = !q || card.dataset.search.includes(q);
                    card.style.display = (matchesKind && matchesText) ? '' : 'none';
                }});
                sections.forEach(sec => {{
                    const visible = sec.querySelectorAll('.paper-card:not([style*="display: none"])').length;
                    sec.style.display = visible > 0 ? '' : 'none';
                }});
            }}

            searchInput.addEventListener('input', applyFilters);
            filterBtns.forEach(btn => {{
                btn.addEventListener('click', () => {{
                    filterBtns.forEach(b => b.classList.remove('active'));
                    btn.classList.add('active');
                    activeKind = btn.dataset.filter;
                    applyFilters();
                }});
            }});
        }})();
    </script>
</body>
</html>"""
    return page_html, total_cards, paired_count


def render_class_index(cls_num: int, subject_cards: list[dict]) -> str:
    cards_html = []
    for sc in subject_cards:
        cards_html.append(f"""
                <a href="kerala-state-class{cls_num}-{sc['slug']}.html" class="subject-card {sc['css_cls']}">
                    <i class="fa-solid {sc['icon']} fa-3x"></i>
                    <span class="subject-name">{html.escape(sc['name'])}</span>
                    <span class="subject-detail">{sc['count']} Papers ({sc['paired']} w/ Keys)</span>
                </a>""")

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Kerala State Board - Class {cls_num} Papers | EduHome</title>
    <meta name="description" content="Download Kerala State Board Class {cls_num} Previous Year Question Papers and Answer Keys by subject.">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css" crossorigin="anonymous" referrerpolicy="no-referrer" />
    <link rel="stylesheet" href="../styles.css">
</head>
<body>
    <header>
        <h1>Kerala State Board - Class {cls_num}</h1>
        <p>Select a Subject</p>
    </header>
    <nav class="breadcrumbs">
        <a href="../index.html">Home</a> &gt; <a href="../kerala-state.html">Kerala State Board</a> &gt; Class {cls_num}
    </nav>
    <div class="back-link-container">
        <a href="../kerala-state.html" class="back-link"><i class="fa-solid fa-arrow-left"></i> Back to Class Section</a>
    </div>
    <main>
        <section class="search-section">
            <input type="text" id="searchBar" placeholder="Search for a Class {cls_num} subject...">
        </section>
        <section class="subject-grid-container">
            <h2>Select a Subject:</h2>
            <div class="subject-grid" id="subjectGrid">
                {''.join(cards_html)}
            </div>
        </section>
    </main>
    <footer>
        <p>&copy; 2026 EduHome | Kerala State Board Class {cls_num}</p>
    </footer>
    <script>
        document.getElementById('searchBar').addEventListener('input', function(e) {{
            const q = e.target.value.trim().toLowerCase();
            document.querySelectorAll('.subject-card').forEach(card => {{
                const text = card.textContent.toLowerCase();
                card.style.display = text.includes(q) ? '' : 'none';
            }});
        }});
    </script>
</body>
</html>"""


def main():
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    gdrive_map = json.loads(GDRIVE_MAP_PATH.read_text(encoding="utf-8"))

    by_class: dict[int, dict[str, list[dict]]] = {6: {}, 7: {}, 8: {}, 9: {}}
    for item in manifest:
        drive_url = gdrive_map.get(item["rel_path"])
        if drive_url:
            by_class[item["class"]].setdefault(item["subject"], []).append({
                **item,
                "drive_url": drive_url,
            })

    for cls_num in (6, 7, 8, 9):
        cls_dir = STUDY_DIR / f"cs{cls_num}"
        cls_dir.mkdir(parents=True, exist_ok=True)
        subject_cards = []
        total_c = 0
        total_p = 0
        for subj_name, items in sorted(by_class[cls_num].items(), key=lambda x: -len(x[1])):
            meta = SUBJECT_META.get(subj_name, SUBJECT_META["General / All Subjects"])
            subj_html, card_cnt, paired_cnt = render_subject_page(cls_num, subj_name, meta, items)
            out_file = cls_dir / f"kerala-state-class{cls_num}-{meta['slug']}.html"
            out_file.write_text(subj_html, encoding="utf-8")
            total_c += card_cnt
            total_p += paired_cnt
            subject_cards.append({
                "name": subj_name,
                "slug": meta["slug"],
                "icon": meta["icon"],
                "css_cls": meta["css_cls"],
                "count": card_cnt,
                "paired": paired_cnt,
            })

        idx_html = render_class_index(cls_num, subject_cards)
        (cls_dir / f"kerala-state-class{cls_num}.html").write_text(idx_html, encoding="utf-8")
        print(f"Class {cls_num}: {len(subject_cards)} subjects, {total_c} cards ({total_p} paired QP+Key)")


if __name__ == "__main__":
    main()
