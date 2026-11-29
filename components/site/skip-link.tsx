/**
 * First focusable element of every page: "Aller au contenu" targets the `main`
 * landmark (`#contenu`). Shared by the site root layout and the global 404
 * document so both keep the same first-tab-stop contract.
 *
 * The visible state lives in `globals.css` under `[data-skip-link]`: the link is
 * `position: fixed` from the start and its hidden state is clipped, so Tab is
 * the only thing that changes — it cannot push the sticky header or `<main>`
 * down (#59). The stylesheet owns the pill because it must beat the utilities
 * layer while staying one rule shared by every document that renders it.
 */
export function SkipLink() {
  return (
    <a href="#contenu" data-skip-link>
      Aller au contenu
    </a>
  )
}
