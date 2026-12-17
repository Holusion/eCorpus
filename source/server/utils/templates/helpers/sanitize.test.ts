import Handlebars from "handlebars";
import { preformatIntro, sanitizeCopyright, sanitizeIntro, sanitizeIntroHelper, sanitizeTitle, sanitizeTitleHelper } from "./sanitize.js";

describe("sanitize helpers", function () {
  describe("sanitizeIntro", function () {
    it("keeps paragraphs, line breaks, headings and text styles", function () {
      const intro = "<h2>Seclin</h2><p>La <b>collégiale</b>,<br />XI<sup>e</sup> <i>siècle</i></p><h6>Note</h6>";
      expect(sanitizeIntro(intro)).to.equal(intro);
    });

    it("keeps links, without scripts", function () {
      expect(sanitizeIntro(`<a href="https://ecorpus.eu" target="_blank">site</a>`))
        .to.equal(`<a href="https://ecorpus.eu" target="_blank">site</a>`);
      expect(sanitizeIntro(`<a href="javascript:alert(1)">x</a>`)).to.equal(`<a>x</a>`);
    });

    it("drops scripts, event handlers and other elements", function () {
      expect(sanitizeIntro(`<p onclick="alert(1)">a</p><script>alert(1)</script><img src=x onerror="alert(1)"><div>b</div>`))
        .to.equal(`<p>a</p>b`);
    });

    it("escapes text that isn't markup", function () {
      expect(sanitizeIntro(`1 < 2 & 3 > 2`)).to.equal(`1 &lt; 2 &amp; 3 &gt; 2`);
    });
  });

  describe("sanitizeTitle", function () {
    it("keeps italics only", function () {
      expect(sanitizeTitle(`<i>Bison</i> <b>bonasus</b><script>alert(1)</script>`)).to.equal(`<i>Bison</i> bonasus`);
    });
  });

  describe("sanitizeCopyright", function () {
    it("keeps bold, italics and links", function () {
      const copyright = `<b>©</b> <i>Holusion</i>, <a href="https://holusion.com" target="_blank">site</a>`;
      expect(sanitizeCopyright(copyright)).to.equal(copyright);
    });

    it("drops other elements and scripts", function () {
      expect(sanitizeCopyright(`<p>a</p><a href="javascript:alert(1)" onclick="x">b</a><script>alert(1)</script>`))
        .to.equal(`a<a>b</a>`);
    });
  });

  describe("preformatIntro", function () {
    it("drops line breaks next to paragraphs, headings and <br>", function () {
      expect(preformatIntro("<h2>Title</h2>\n<p>a<br>\nb</p>\n\n<p>c</p>")).to.equal("<h2>Title</h2><p>a<br>b</p><p>c</p>");
    });

    it("keeps line breaks in plain text", function () {
      expect(preformatIntro("a\nb\n\nc")).to.equal("a\nb\n\nc");
    });
  });

  describe("in a template", function () {
    const hbs = Handlebars.create();
    hbs.registerHelper({ sanitizeIntro: sanitizeIntroHelper, sanitizeTitle: sanitizeTitleHelper });

    it("renders the allowed HTML unescaped", function () {
      const tpl = hbs.compile(`<h2>{{sanitizeTitle title}}</h2><div>{{sanitizeIntro intro}}</div>`);
      expect(tpl({ title: `<i>T</i><img src=x>`, intro: `<p>a</p>\n<script>x</script>` }))
        .to.equal(`<h2><i>T</i></h2><div><p>a</p></div>`);
    });

    it("renders nothing for a missing value", function () {
      const tpl = hbs.compile(`[{{sanitizeTitle title}}][{{sanitizeIntro intro}}]`);
      expect(tpl({})).to.equal(`[][]`);
    });
  });
});
