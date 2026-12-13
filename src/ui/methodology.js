// Methodology tab: section nav, copy with computed {tokens}, “To confirm” boxes, downloads, version and the
// data cut-off date. Copy that depends on the data generation is a { v1, v2 } pair (see forData in dom.js).
import { downloadsFor, SHOW_DRAFT_MARKERS } from "../config.js";
import { h, fmt, forData } from "./dom.js";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** “2026-12-06” → “6 Dec 2026” (same style as meta.json’s date). */
export function formatIsoDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : null;
}

export function createMethodology(ctx) {
  const { copy, facts, model } = ctx;
  const m = copy.methodology;
  const gen = model.generation;
  const pick = (x) => forData(x, gen, facts);

  // {reportLink} becomes a real link when copy.header.reportUrl is set, else a visible placeholder.
  const reportLink = () =>
    copy.header.reportUrl
      ? h(
          "a",
          { href: copy.header.reportUrl, target: "_blank", rel: "noopener" },
          copy.header.readReport,
        )
      : h(
          "span",
          { class: "placeholder" },
          `${copy.header.readReport} ${copy.header.reportUrlPlaceholder}`,
        );
  const para = (raw) => {
    const text = pick(raw);
    if (text == null) return null;
    const parts = fmt(text, facts).split("{reportLink}");
    return h(
      "p",
      {},
      parts.flatMap((p, i) => (i ? [reportLink(), p] : [p])),
    );
  };
  const confirmBox = (raw) => {
    const text = pick(raw);
    return SHOW_DRAFT_MARKERS && text
      ? h(
          "div",
          { class: "to-confirm" },
          h("strong", {}, m.toConfirm),
          ` ${fmt(text, facts)}`,
        )
      : null;
  };

  // data/meta.json: a field that is null (or empty) shows “<Label>: to be confirmed”, never null or a bracket.
  const meta = model.meta ?? {};
  const mf = m.metaFields;
  const isEmpty = (k) => meta[k] == null || String(meta[k]).trim() === "";
  // With an empty toBeConfirmed text the label stands alone (no dangling “: ”).
  const tbc = (k) =>
    h(
      "span",
      { class: "meta-tbc" },
      mf.toBeConfirmed ? `${mf[k]}: ${mf.toBeConfirmed}` : mf[k],
    );
  const metaLine = ["version", "date", "contact"].map((k) =>
    isEmpty(k)
      ? tbc(k)
      : k === "version"
        ? `${mf.version} ${meta[k]}`
        : k === "contact" && /^[^\s@]+@[^\s@]+$/.test(meta[k])
          ? h("a", { href: `mailto:${meta[k]}` }, meta[k])
          : meta[k],
  );
  const metaField = (k) =>
    h(
      "p",
      { class: `meta-field meta-field--${k}` },
      isEmpty(k) ? tbc(k) : `${mf[k]}: ${meta[k]}`,
    );
  // Cut-off date: the date of the data step run that published the data (data_version.json, v2 data).
  const cutoff = formatIsoDate(model.dataVersion?.cutoff_date);
  const cutoffLine = h(
    "p",
    { class: "cutoff" },
    `${m.cutoffLabel} `,
    cutoff
      ? h("strong", {}, cutoff)
      : h("span", { class: "meta-tbc" }, m.cutoffPlaceholder),
  );

  const sections = m.sections
    .filter((s) => !s.data || s.data === gen)
    .map((s) => {
      const fields = (s.fields ?? [])
        .map(([f, d]) => [f, pick(d)])
        .filter(([, d]) => d != null);
      const bullets = (s.bullets ?? []).map(pick).filter((b) => b != null);
      return h(
        "section",
        { class: "meth-section", id: s.id, "aria-labelledby": `${s.id}-h` },
        h("h2", { id: `${s.id}-h` }, pick(s.heading)),
        (s.paragraphs ?? []).map(para),
        fields.length
          ? h(
              "table",
              { class: "fields" },
              h(
                "tbody",
                {},
                fields.map(([f, d]) =>
                  h(
                    "tr",
                    {},
                    h("th", { scope: "row" }, f),
                    h("td", {}, fmt(d, facts)),
                  ),
                ),
              ),
            )
          : null,
        bullets.length
          ? h(
              "ul",
              {},
              bullets.map((b) => h("li", {}, fmt(b, facts))),
            )
          : null,
        confirmBox(s.confirm),
        s.downloads
          ? [
              // metaField("licence"),
              // metaField("citation"),
              h(
                "ul",
                { class: "downloads" },
                downloadsFor(gen).map((d) =>
                  h(
                    "li",
                    {},
                    h(
                      "a",
                      {
                        class: "btn btn--outline",
                        href: `data/${d.file}`,
                        download: d.file,
                        title: d.label,
                      },
                      d.file,
                    ),
                  ),
                ),
              ),
              // cutoffLine.cloneNode(true),
            ]
          : null,
        s.meta
          ? [
              h(
                "p",
                {},
                metaLine.flatMap((x, i) => (i ? [" · ", x] : [x])),
              ),
              metaField("source_report_version"),
              cutoffLine,
            ]
          : null,
      );
    });

  const navSections = m.sections.filter((s) => !s.data || s.data === gen);
  const el = h(
    "div",
    { class: "methodology", hidden: true },
    h(
      "nav",
      { class: "meth-nav", "aria-label": m.contents },
      h("h2", { class: "meth-nav__heading" }, m.contents),
      h(
        "ul",
        {},
        navSections.map((s) =>
          h("li", {}, h("a", { href: `#${s.id}` }, s.nav)),
        ),
      ),
    ),
    h(
      "article",
      { class: "meth-body" },
      h("h1", { class: "meth-title", tabindex: "-1" }, m.title),
      SHOW_DRAFT_MARKERS
        ? h("p", { class: "draft-banner" }, m.draftBanner)
        : null,
      sections,
    ),
  );

  return {
    el,
    update(state) {
      el.hidden = state.tab !== "methodology";
    },
    scrollTo(id) {
      const target = id
        ? el.querySelector(`#${CSS.escape(id)}`)
        : el.querySelector(".meth-title");
      if (!target) return;
      target.scrollIntoView({ block: "start" });
      const focusable = id ? target.querySelector("h2") : target;
      if (focusable) {
        focusable.setAttribute("tabindex", "-1");
        focusable.focus({ preventScroll: true });
      }
    },
  };
}
