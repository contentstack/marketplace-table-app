// Stand-in for the "pretty" package. package.json declares it as a dependency and
// "overrides" points every other request for "pretty" (Venus) at it.
//
// @contentstack/venus-components calls pretty() in one place only: jsonToHtml, which turns
// JSON rich-text content into an HTML string. This app renders no rich-text editor, so that
// path never runs here. The real package pulls in js-beautify, glob, minimatch and
// editorconfig, which ship in the bundle unused and carry open advisories with no fix.
//
// pretty() only re-indents HTML; returning the string unchanged keeps it valid HTML.
// Remove this folder, the dependency and the override once Venus stops depending on "pretty".
module.exports = function pretty(str) {
  return str;
};
