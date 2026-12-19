// HWPX paragraph reading. Made-up text only.
import assert from "node:assert/strict"
import { test } from "node:test"
import { sectionXmlText } from "../src/lib/hwp"

test("highlight marks stay out of the text and fixed-width spaces become spaces", () => {
  const xml =
    '<hp:p><hp:run><hp:t><hp:markpenBegin color="#FFFF00"/>제출<hp:fwSpace/>마감<hp:markpenEnd/>: 4월<hp:nbSpace/>9일</hp:t></hp:run></hp:p>'
  assert.deepEqual(sectionXmlText(xml), ["제출 마감: 4월 9일"])
})

test("a table row is one line and a layout tag adds nothing", () => {
  const xml =
    '<hp:p><hp:run><hp:tbl><hp:sz width="1"/><hp:tr><hp:tc><hp:p><hp:run><hp:t>급식비</hp:t></hp:run></hp:p></hp:tc>' +
    "<hp:tc><hp:p><hp:run><hp:t>58,000원</hp:t></hp:run></hp:p></hp:tc></hp:tr></hp:tbl></hp:run></hp:p>"
  assert.deepEqual(sectionXmlText(xml).filter(Boolean), ["급식비 | 58,000원"])
})
