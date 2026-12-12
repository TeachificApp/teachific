/**
 * RichTextEditor — TipTap-based WYSIWYG editor for Course360
 *
 * Features:
 *  - Full text formatting: bold, italic, underline, strikethrough, code
 *  - Headings H1–H3, paragraph
 *  - Text alignment: left, center, right, justify
 *  - Text color picker (12 preset colors + reset)
 *  - Bullet and numbered lists, blockquote, horizontal rule
 *  - Image insertion: URL or local file upload (hosted in storage)
 *  - Video upload: direct file upload → auto-saved to Media Repository → inline <video>
 *  - YouTube / video URL embedding
 *  - Raw HTML code insert dialog
 *  - Hyperlink insert/remove dialog
 *  - Sticky toolbar (stays visible while scrolling long content)
 *  - Bubble menu for quick formatting on selection
 *  - Configurable minHeight / maxHeight
 *
 * Exports:
 *   default  RichTextEditor   — controlled editor (value / onChange)
 *   named    RichTextDisplay  — read-only HTML renderer
 */

import { useEditor, useEditorState, EditorContent, Node, mergeAttributes } from "@tiptap/react";
import { DOMParser as PmDOMParser } from "@tiptap/pm/model";
import { createStyledMathExtensions } from "./richTextMathNodes";
import katex from "katex";
import "katex/dist/katex.min.css";
import StarterKit from "@tiptap/starter-kit";
import { ImageResize } from "tiptap-extension-resize-image";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import TextAlign from "@tiptap/extension-text-align";
import Underline from "@tiptap/extension-underline";
import Color from "@tiptap/extension-color";
import { TextStyle, FontFamily, FontSize } from "@tiptap/extension-text-style";
import { useOrgScope } from "@/hooks/useOrgScope";
import Youtube from "@tiptap/extension-youtube";
import { Table } from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import { mergeEmojiOnlyPlainTextLines, normalizePastedRichTextHtml, plainTextToPasteHtml, shouldFallbackToPlainTextEmojiPaste, shouldUsePlainTextMathPaste, upgradeMathTextInHtml, pastedHtmlHasRealImages, pastedHtmlHasContent } from "../../../shared/richTextPasteTransform";
import { normalizeLatex, pastedMathTextToHtml } from "../../../shared/richTextMath";
import { normalizeAuthoredLink } from "@shared/course360AuthoredLinks";
import { normalizeAuthoredHtmlLinks } from "@/lib/course360AuthoredHtmlLinks";

// TipTap rejects plain relative paths such as lessons/intro. Allow only scheme-less
// paths in addition to its URI check; explicit schemes retain TipTap's safety check.
const isAllowedEditorLink = (url: string, { defaultValidate }: { defaultValidate: (url: string) => boolean }) =>
  defaultValidate(url) || /^[a-z0-9_.~-]+(?:[/?#][^\\\s:]*)?$/i.test(url);

// Extended Table with borderless attribute
const CustomTable = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      borderless: {
        default: false,
        parseHTML: (el) => el.classList.contains("table-borderless"),
        renderHTML: (attrs) => {
          if (!attrs.borderless) return {};
          return { class: "table-borderless" };
        },
      },
    };
  },
});

// Extended TableCell with backgroundColor and borderColor attributes
const CustomTableCell = TableCell.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      backgroundColor: {
        default: null,
        parseHTML: (el) => el.style.backgroundColor || null,
        renderHTML: (attrs) => {
          if (!attrs.backgroundColor) return {};
          return { style: `background-color: ${attrs.backgroundColor}` };
        },
      },
      borderColor: {
        default: null,
        parseHTML: (el) => el.style.borderColor || null,
        renderHTML: (attrs) => {
          if (!attrs.borderColor) return {};
          return { style: `border-color: ${attrs.borderColor}` };
        },
      },
    };
  },
});

const CustomTableHeader = TableHeader.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      backgroundColor: {
        default: null,
        parseHTML: (el) => el.style.backgroundColor || null,
        renderHTML: (attrs) => {
          if (!attrs.backgroundColor) return {};
          return { style: `background-color: ${attrs.backgroundColor}` };
        },
      },
      borderColor: {
        default: null,
        parseHTML: (el) => el.style.borderColor || null,
        renderHTML: (attrs) => {
          if (!attrs.borderColor) return {};
          return { style: `border-color: ${attrs.borderColor}` };
        },
      },
    };
  },
});
import React, { useState, useRef, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Link as LinkIcon,
  Youtube as YoutubeIcon,
  Code2,
  Undo,
  Redo,
  Minus,
  Quote,
  Palette,
  FileCode,
  X,
  Upload,
  Smile,
  Video,
  MousePointerClick,
  WrapText,
  MoveLeft,
  MoveRight,
  MoveHorizontal,
  Table as TableIcon,
  Rows3,
  Columns3,
  Merge,
  Split,
  Trash2 as TrashIcon,
  ChevronDown,
  EyeOff,
  Eye,
  Pipette,
} from "lucide-react";
import { cn } from "@/lib/utils";
import Picker from "@emoji-mart/react";
import data from "@emoji-mart/data";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// ─── Custom Video TipTap Node ─────────────────────────────────────────────────

const VideoNode = Node.create({
  name: "video",
  group: "block",
  atom: true,

  addAttributes() {
    return {
      src: { default: null },
      controls: { default: true },
      width: { default: "100%" },
    };
  },

  parseHTML() {
    return [{ tag: "video" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["video", mergeAttributes({ controls: true, style: "max-width:100%;border-radius:8px;margin:0.5em 0;" }, HTMLAttributes)];
  },
});

// ─── Custom CTA Button TipTap Node ──────────────────────────────────────────
// TipTap v3 strips data-* attributes from unknown <span> elements.
// This inline atom node preserves all CTA button attributes through parse/serialize.
const CtaButtonNode = Node.create({
  name: "ctaButton",
  group: "inline",
  inline: true,
  atom: true,

  addAttributes() {
    return {
      // The visible button text
      label: { default: "" },
      // Inline style string (background, color, padding, etc.)
      buttonStyle: { default: "" },
      // Action type
      action: { default: "url" },
      // URL for action=url
      link: { default: null },
      // Email for action=send_email
      email: { default: null },
      // Phone for action=phone
      phone: { default: null },
      // Anchor for action=scroll_to_section
      anchor: { default: null },
      // Popup URL/embed for action=open_popup
      popup: { default: null },
      // Download URL for action=download_file
      download: { default: null },
      // Checkout type for action=direct_checkout
      checkoutType: { default: null },
      // Checkout product ID for action=direct_checkout
      checkoutId: { default: null },
      // Pricing option ID for action=pricing_option
      pricingOption: { default: null },
    };
  },

  parseHTML() {
    return [{
      tag: "span[data-cta-btn]",
      getAttrs: (el: HTMLElement) => ({
        label: el.textContent ?? "",
        buttonStyle: el.getAttribute("style") ?? "",
        action: el.getAttribute("data-action") ?? "url",
        link: el.getAttribute("data-link"),
        email: el.getAttribute("data-email"),
        phone: el.getAttribute("data-phone"),
        anchor: el.getAttribute("data-anchor"),
        popup: el.getAttribute("data-popup"),
        download: el.getAttribute("data-download"),
        checkoutType: el.getAttribute("data-checkout-type"),
        checkoutId: el.getAttribute("data-checkout-id"),
        pricingOption: el.getAttribute("data-pricing-option"),
      }),
    }];
  },

  renderHTML({ HTMLAttributes }) {
    const { label, buttonStyle, action, link, email, phone, anchor, popup, download, checkoutType, checkoutId, pricingOption } = HTMLAttributes;
    const attrs: Record<string, string> = {
      "data-cta-btn": "1",
      style: buttonStyle ?? "",
      "data-action": action ?? "url",
    };
    if (link) attrs["data-link"] = link;
    if (email) attrs["data-email"] = email;
    if (phone) attrs["data-phone"] = phone;
    if (anchor) attrs["data-anchor"] = anchor;
    if (popup) attrs["data-popup"] = popup;
    if (download) attrs["data-download"] = download;
    if (checkoutType) attrs["data-checkout-type"] = checkoutType;
    if (checkoutId != null) attrs["data-checkout-id"] = String(checkoutId);
    if (pricingOption != null) attrs["data-pricing-option"] = String(pricingOption);
    return ["span", attrs, label ?? ""];
  },
});

// ─── Types ────────────────────────────────────────────────────────────────────

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
  maxHeight?: number;
  className?: string;
  disabled?: boolean;
  /** Optional: pass courseId to enable pricing option checkout in CTA dialog */
  courseId?: number;
}

// CTA action types available in rich text
type RteCTAAction = "url" | "scroll_to_section" | "direct_checkout" | "pricing_option" | "open_popup" | "download_file" | "send_email" | "phone";
const RTE_CTA_ACTION_LABELS: Record<RteCTAAction, string> = {
  url: "Link to URL",
  scroll_to_section: "Scroll to Section",
  direct_checkout: "Direct Checkout (Stripe)",
  pricing_option: "Pricing Option Checkout",
  open_popup: "Open Video / Popup",
  download_file: "Download File",
  send_email: "Send Email",
  phone: "Phone Number",
};

// ─── Toolbar Button ───────────────────────────────────────────────────────────

function ToolbarBtn({
  onClick,
  active,
  disabled,
  title,
  children,
}: {
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onMouseDown={(e) => { e.preventDefault(); if (!disabled) onClick(); }}
      className={`w-7 h-7 flex items-center justify-center rounded transition-all text-sm flex-shrink-0 ${
        active
          ? "bg-[#149096] text-white"
          : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
      } ${disabled ? "opacity-30 cursor-not-allowed pointer-events-none" : "cursor-pointer"}`}
    >
      {children}
    </button>
  );
}

function Sep() {
  return <div className="w-px h-5 bg-gray-200 mx-0.5 flex-shrink-0 self-center" />;
}

const TEXT_COLORS = [
  "#000000", "#374151", "#6B7280", "#EF4444", "#F97316",
  "#EAB308", "#22C55E", "#149096", "#3B82F6", "#8B5CF6",
  "#EC4899", "#FFFFFF",
];

// Font choices for the toolbar. Google fonts here are loaded in client/index.html.
export const RICH_TEXT_FONT_FAMILIES: { label: string; value: string }[] = [
  { label: "Inter", value: "Inter, sans-serif" },
  { label: "Arial", value: "Arial, Helvetica, sans-serif" },
  { label: "Verdana", value: "Verdana, Geneva, sans-serif" },
  { label: "Roboto", value: "Roboto, sans-serif" },
  { label: "Open Sans", value: "'Open Sans', sans-serif" },
  { label: "Lato", value: "Lato, sans-serif" },
  { label: "Montserrat", value: "Montserrat, sans-serif" },
  { label: "Poppins", value: "Poppins, sans-serif" },
  { label: "Georgia", value: "Georgia, serif" },
  { label: "Times New Roman", value: "'Times New Roman', Times, serif" },
  { label: "Merriweather", value: "Merriweather, serif" },
  { label: "Playfair Display", value: "'Playfair Display', serif" },
  { label: "Courier New", value: "'Courier New', Courier, monospace" },
];

export const RICH_TEXT_FONT_SIZES = ["10px", "12px", "14px", "16px", "18px", "20px", "24px", "28px", "32px", "36px", "48px", "60px", "72px"];

/**
 * Fonts and sizes copied from Word, Google Docs or web pages (e.g. 11pt Calibri on every span) are
 * dropped so pasted text matches the lesson. Copies from this editor keep the fonts authors chose.
 */
const stripForeignFontStyles = (html: string): string => {
  if (!html || typeof document === "undefined" || /data-pm-slice/i.test(html)) return html;
  if (!/font-(family|size)/i.test(html)) return html;
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  tpl.content.querySelectorAll<HTMLElement>("[style]").forEach(el => {
    el.style.removeProperty("font-family");
    el.style.removeProperty("font-size");
    if (!el.getAttribute("style")?.trim()) el.removeAttribute("style");
  });
  return tpl.innerHTML;
};

const normalizeEditorPaste = (html: string): string => normalizePastedRichTextHtml(stripForeignFontStyles(html));

/** First family name in a CSS font-family list, lower-cased and unquoted, for matching. */
const fontKey = (family: string | null | undefined) =>
  (family || "").split(",")[0].trim().replace(/^['"]|['"]$/g, "").toLowerCase();

const CHUNK_SIZE = 5 * 1024 * 1024; // 5 MB chunks

// ─── Video Upload Helper ──────────────────────────────────────────────────────

async function uploadVideoToMediaRepo(
  file: File,
  onProgress: (pct: number) => void,
): Promise<string> {
  const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));

  // 1. Create an active-organization repository upload session.
  const initRes = await fetch("/api/chunked/media/initiate", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      filename: file.name,
      contentType: file.type || "video/mp4",
      totalChunks,
      repositoryUpload: true,
      title: file.name.replace(/\.[^.]+$/, ""),
      access: "public",
      notes: "Uploaded via rich text editor",
    }),
  });
  if (!initRes.ok) {
    const e = await initRes.json().catch(() => ({}));
    throw new Error(e.error ?? "Failed to initialize upload");
  }
  const { uploadId } = await initRes.json();

  // 2. Send chunks
  for (let i = 0; i < totalChunks; i++) {
    const start = i * CHUNK_SIZE;
    const end = Math.min(start + CHUNK_SIZE, file.size);
    const chunk = file.slice(start, end);

    const fd = new FormData();
    fd.append("chunk", chunk, file.name);
    fd.append("chunkIndex", String(i));

    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          const overall = Math.round(((i + e.loaded / e.total) / totalChunks) * 100);
          onProgress(overall);
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve();
        } else {
          try { reject(new Error(JSON.parse(xhr.responseText)?.error ?? "Chunk upload failed")); }
          catch { reject(new Error("Chunk upload failed")); }
        }
      };
      xhr.onerror = () => reject(new Error("Network error on chunk " + i));
      xhr.open("POST", `/api/chunked/media/chunk/${uploadId}`);
      xhr.withCredentials = true;
      xhr.send(fd);
    });
  }

  const finalizeRes = await fetch(`/api/chunked/media/finalize/${uploadId}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  if (!finalizeRes.ok) {
    const e = await finalizeRes.json().catch(() => ({}));
    throw new Error(e.error ?? "Failed to finalize upload");
  }
  const result = await finalizeRes.json() as { slug?: string };
  if (!result.slug) throw new Error("Upload completed but no Media Repository asset was created");
  return `/api/media/${encodeURIComponent(result.slug)}/download`;
}

// ─── Media Style Panel ───────────────────────────────────────────────────────

function MediaStylePanel({ editor, onClose }: { editor: any; onClose: () => void }) {
  // Read current style from selected image or video node
  const getNodeStyle = () => {
    const { state } = editor;
    const { from } = state.selection;
    let style = "";
    state.doc.nodesBetween(Math.max(0, from - 1), Math.min(state.doc.content.size, from + 1), (node: any) => {
      if (["image", "imageResize", "video"].includes(node.type.name)) {
        style = node.attrs.style ?? node.attrs.wrapperStyle ?? "";
        return false;
      }
    });
    return style;
  };

  const parseStyleProp = (style: string, prop: string) => {
    const m = style.match(new RegExp(`${prop}:\\s*([^;]+)`));
    return m ? m[1].trim() : "";
  };

  const currentStyle = getNodeStyle();
  const [borderWidth, setBorderWidth] = React.useState(parseStyleProp(currentStyle, "border-width") || "0px");
  const [borderColor, setBorderColor] = React.useState(parseStyleProp(currentStyle, "border-color") || "#d1d5db");
  const [borderStyle, setBorderStyle] = React.useState(parseStyleProp(currentStyle, "border-style") || "solid");
  const [borderRadius, setBorderRadius] = React.useState(parseStyleProp(currentStyle, "border-radius") || "0px");
  const [shadow, setShadow] = React.useState(parseStyleProp(currentStyle, "box-shadow") || "none");
  const [marginTop, setMarginTop] = React.useState(parseStyleProp(currentStyle, "margin-top") || "8px");
  const [marginBottom, setMarginBottom] = React.useState(parseStyleProp(currentStyle, "margin-bottom") || "8px");
  const [marginLeft, setMarginLeft] = React.useState(parseStyleProp(currentStyle, "margin-left") || "0px");
  const [marginRight, setMarginRight] = React.useState(parseStyleProp(currentStyle, "margin-right") || "0px");

  const applyStyle = () => {
    const styleStr = [
      `border-width: ${borderWidth}`,
      `border-color: ${borderColor}`,
      `border-style: ${borderStyle}`,
      `border-radius: ${borderRadius}`,
      `box-shadow: ${shadow}`,
      `margin-top: ${marginTop}`,
      `margin-bottom: ${marginBottom}`,
      `margin-left: ${marginLeft}`,
      `margin-right: ${marginRight}`,
    ].join("; ");
    const { state } = editor;
    const { from } = state.selection;
    state.doc.nodesBetween(Math.max(0, from - 1), Math.min(state.doc.content.size, from + 1), (node: any) => {
      if (["image", "imageResize"].includes(node.type.name)) {
        editor.chain().focus().updateAttributes(node.type.name, { style: styleStr }).run();
        return false;
      }
      if (node.type.name === "video") {
        editor.chain().focus().updateAttributes("video", { style: styleStr }).run();
        return false;
      }
    });
    onClose();
  };

  const SHADOW_PRESETS = [
    { label: "None", value: "none" },
    { label: "Soft", value: "0 2px 8px rgba(0,0,0,0.10)" },
    { label: "Medium", value: "0 4px 16px rgba(0,0,0,0.15)" },
    { label: "Strong", value: "0 8px 32px rgba(0,0,0,0.22)" },
    { label: "Organization", value: "0 4px 16px color-mix(in_srgb, var(--org-primary) 30%, transparent)" },
  ];

  const RADIUS_PRESETS = [
    { label: "None", value: "0px" },
    { label: "Sm", value: "4px" },
    { label: "Md", value: "8px" },
    { label: "Lg", value: "16px" },
    { label: "Full", value: "9999px" },
  ];

  return (
    <div className="absolute top-9 left-0 z-50 bg-white border border-gray-200 rounded-xl shadow-xl p-3 w-72" onMouseLeave={onClose}>
      <p className="text-xs font-semibold text-gray-700 mb-2">Image / Video Style</p>
      <div className="space-y-2.5">
        {/* Border */}
        <div>
          <label className="text-xs text-gray-500 block mb-1">Border</label>
          <div className="flex items-center gap-2">
            <input type="number" min={0} max={20} value={parseInt(borderWidth)||0}
              onChange={e => setBorderWidth(`${e.target.value}px`)}
              className="w-14 h-7 text-xs border border-gray-200 rounded px-2" />
            <span className="text-xs text-gray-400">px</span>
            <select value={borderStyle} onChange={e => setBorderStyle(e.target.value)}
              className="flex-1 h-7 text-xs border border-gray-200 rounded px-1">
              <option value="solid">Solid</option>
              <option value="dashed">Dashed</option>
              <option value="dotted">Dotted</option>
              <option value="double">Double</option>
            </select>
            <input type="color" value={borderColor} onChange={e => setBorderColor(e.target.value)}
              className="w-7 h-7 rounded border border-gray-200 cursor-pointer p-0" />
          </div>
        </div>
        {/* Corner Radius */}
        <div>
          <label className="text-xs text-gray-500 block mb-1">Corner Radius</label>
          <div className="flex gap-1 flex-wrap">
            {RADIUS_PRESETS.map(p => (
              <button key={p.value} type="button"
                className={`px-2 py-0.5 text-xs rounded border ${borderRadius === p.value ? "bg-[var(--org-primary)] text-white border-[var(--org-primary)]" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}
                onMouseDown={(e) => { e.preventDefault(); setBorderRadius(p.value); }}>
                {p.label}
              </button>
            ))}
            <input type="text" value={borderRadius} onChange={e => setBorderRadius(e.target.value)}
              className="w-16 h-6 text-xs border border-gray-200 rounded px-1" placeholder="8px" />
          </div>
        </div>
        {/* Shadow */}
        <div>
          <label className="text-xs text-gray-500 block mb-1">Shadow</label>
          <div className="flex gap-1 flex-wrap">
            {SHADOW_PRESETS.map(p => (
              <button key={p.label} type="button"
                className={`px-2 py-0.5 text-xs rounded border ${shadow === p.value ? "bg-[var(--org-primary)] text-white border-[var(--org-primary)]" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}
                onMouseDown={(e) => { e.preventDefault(); setShadow(p.value); }}>
                {p.label}
              </button>
            ))}
          </div>
        </div>
        {/* Margins */}
        <div>
          <label className="text-xs text-gray-500 block mb-1">Margin (px)</label>
          <div className="grid grid-cols-2 gap-1.5">
            {[{label:"Top",val:marginTop,set:setMarginTop},{label:"Bottom",val:marginBottom,set:setMarginBottom},{label:"Left",val:marginLeft,set:setMarginLeft},{label:"Right",val:marginRight,set:setMarginRight}].map(({label,val,set}) => (
              <div key={label} className="flex items-center gap-1">
                <span className="text-xs text-gray-400 w-10">{label}</span>
                <input type="number" min={0} max={200} value={parseInt(val)||0}
                  onChange={e => set(`${e.target.value}px`)}
                  className="flex-1 h-6 text-xs border border-gray-200 rounded px-1" />
              </div>
            ))}
          </div>
        </div>
        <button type="button" className="w-full py-1.5 text-sm font-medium text-white rounded-lg bg-[var(--org-primary)] hover:brightness-90"
          onMouseDown={(e) => { e.preventDefault(); applyStyle(); }}>
          Apply Style
        </button>
        <button type="button" className="w-full py-1 text-xs text-gray-400 hover:text-gray-600"
          onMouseDown={(e) => {
            e.preventDefault();
            const { state } = editor;
            const { from } = state.selection;
            state.doc.nodesBetween(Math.max(0, from - 1), Math.min(state.doc.content.size, from + 1), (node: any) => {
              if (["image", "imageResize", "video"].includes(node.type.name)) {
                editor.chain().focus().updateAttributes(node.type.name, { style: "" }).run();
                return false;
              }
            });
            onClose();
          }}>
          Reset style
        </button>
      </div>
    </div>
  );
}

// ─── Main Editor ──────────────────────────────────────────────────────────────

export function RichTextEditor({
  value,
  onChange,
  placeholder = "Write here…",
  minHeight = 160,
  maxHeight = 600,
  className,
  disabled = false,
  courseId,
}: RichTextEditorProps) {
  const { orgId, orgs } = useOrgScope();
  const activeOrgSlug = (orgs as any[]).find(org => org.id === orgId)?.slug;
  const editorRef = useRef<ReturnType<typeof useEditor>>(null);
  // Drag-to-resize state
  const [editorHeight, setEditorHeight] = useState(minHeight);
  const dragRef = useRef<{ startY: number; startHeight: number } | null>(null);
  const handleResizeDragStart = (e: React.MouseEvent) => {
    e.preventDefault();
    dragRef.current = { startY: e.clientY, startHeight: editorHeight };
    const onMove = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      const delta = ev.clientY - dragRef.current.startY;
      const newH = Math.max(minHeight, dragRef.current.startHeight + delta);
      setEditorHeight(newH);
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };
  const [imageDialogOpen, setImageDialogOpen] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [imageAlt, setImageAlt] = useState("");
  const [videoDialogOpen, setVideoDialogOpen] = useState(false);
  const [videoUrl, setVideoUrl] = useState("");
  const [videoUploadDialogOpen, setVideoUploadDialogOpen] = useState(false);
  const [videoUploadFile, setVideoUploadFile] = useState<File | null>(null);
  const [videoUploadProgress, setVideoUploadProgress] = useState(0);
  const [videoUploading, setVideoUploading] = useState(false);
  const [htmlDialogOpen, setHtmlDialogOpen] = useState(false);
  const [rawHtml, setRawHtml] = useState("");
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [customColor, setCustomColor] = useState("#149096");
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [ctaDialogOpen, setCtaDialogOpen] = useState(false);
  const [ctaText, setCtaText] = useState("Click Here");
  const [ctaAction, setCtaAction] = useState<RteCTAAction>("url");
  const [ctaUrl, setCtaUrl] = useState("");
  const [ctaEmail, setCtaEmail] = useState("");
  const [ctaPhone, setCtaPhone] = useState("");
  const [ctaAnchor, setCtaAnchor] = useState("");
  const [ctaPopup, setCtaPopup] = useState("");
  const [ctaDownload, setCtaDownload] = useState("");
  const [ctaCheckoutProductType, setCtaCheckoutProductType] = useState("");
  const [ctaCheckoutProductId, setCtaCheckoutProductId] = useState<number | null>(null);
  const [ctaPricingOptionId, setCtaPricingOptionId] = useState<number | null>(null);
  const [ctaBgColor, setCtaBgColor] = useState("#149096");
  const [ctaTextColor, setCtaTextColor] = useState("#ffffff");
  const [ctaSize, setCtaSize] = useState<"sm" | "md" | "lg">("md");
  const [ctaFullWidth, setCtaFullWidth] = useState(false);
  // Fetch pricing options when courseId is available and dialog is open
  const { data: pricingOptions } = trpc.lmsGroup.listPricingOptions.useQuery(
    { courseId: courseId! },
    { enabled: !!courseId && ctaDialogOpen && ctaAction === "pricing_option", staleTime: 30_000 }
  );
  // Fetch product catalog for direct checkout
  const { data: productCatalog } = trpc.funnel.listAllProducts.useQuery(
    { orgSlug: activeOrgSlug },
    { enabled: !!activeOrgSlug && ctaDialogOpen && ctaAction === "direct_checkout", staleTime: 60_000 }
  );
  useEffect(() => { setCtaCheckoutProductId(null); setCtaPricingOptionId(null); }, [orgId]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoFileInputRef = useRef<HTMLInputElement>(null);
  const [tableMenuOpen, setTableMenuOpen] = useState(false);
  const [tableRows, setTableRows] = useState(3);
  const [tableCols, setTableCols] = useState(3);
  const [tableInsertOpen, setTableInsertOpen] = useState(false);
  const [cellBgColor, setCellBgColor] = useState("#ffffff");
  const [cellBorderColor, setCellBorderColor] = useState("#d1d5db");
  const [mediaStyleOpen, setMediaStyleOpen] = useState(false);

  // Display equations are blocks, so bold/color live on the node instead of text marks.
  const styleSelectedMathBlocks = (update: (attrs: Record<string, any>, all: Record<string, any>[]) => Record<string, any>) => {
    const ed = editorRef.current;
    if (!ed) return;
    const { state } = ed;
    const { from, to } = state.selection;
    const found: { pos: number; attrs: Record<string, any> }[] = [];
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (node.type.name === "blockMath") found.push({ pos, attrs: node.attrs });
    });
    if (!found.length) return;
    const all = found.map((item) => item.attrs);
    const tr = state.tr;
    found.forEach(({ pos, attrs }) => tr.setNodeMarkup(pos, undefined, { ...attrs, ...update(attrs, all) }));
    ed.view.dispatch(tr);
  };
  const toggleBoldWithMath = () => {
    editorRef.current?.chain().focus().toggleBold().run();
    styleSelectedMathBlocks((_attrs, all) => ({ bold: !all.every((attrs) => attrs.bold) }));
  };
  const setColorWithMath = (color: string | null) => {
    const chain = editorRef.current?.chain().focus();
    if (color) chain?.setColor(color).run(); else chain?.unsetColor().run();
    styleSelectedMathBlocks(() => ({ color }));
  };

  // Click an equation in the editor to edit its LaTeX (empty input removes it).
  const editMathNode = (kind: "block" | "inline", current: string, pos: number) => {
    const ed = editorRef.current;
    if (!ed || !ed.isEditable) return;
    const next = window.prompt("Edit equation (LaTeX). Leave empty to remove it.", current ?? "");
    if (next === null) return;
    if (!next.trim()) {
      if (kind === "block") ed.commands.deleteBlockMath({ pos });
      else ed.commands.deleteInlineMath({ pos });
      return;
    }
    const latex = normalizeLatex(next);
    if (kind === "block") ed.commands.updateBlockMath({ latex, pos });
    else ed.commands.updateInlineMath({ latex, pos });
  };

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        // StarterKit v3 also registers Link; retain its existing serialization defaults.
        link: { defaultProtocol: "https", isAllowedUri: isAllowedEditorLink },
        hardBreak: {
          // Shift+Enter inserts a <br> (hard break); Enter creates a new paragraph
          keepMarks: true,
        },
      }),
      Underline,
      TextStyle,
      Color,
      FontFamily,
      FontSize,
      TextAlign.configure({ types: ["heading", "paragraph", "blockMath"] }),
      ImageResize.configure({ inline: false, allowBase64: true }),
      VideoNode,
      CtaButtonNode,
      Link.configure({
        openOnClick: false,
        autolink: true,
        defaultProtocol: "https",
        isAllowedUri: isAllowedEditorLink,
        HTMLAttributes: { class: "text-[#149096] underline cursor-pointer" },
      }),
      Youtube.configure({ controls: true, nocookie: true }),
      Placeholder.configure({ placeholder }),
      CustomTable.configure({ resizable: true }),
      TableRow,
      CustomTableHeader,
      CustomTableCell,
      ...createStyledMathExtensions((kind, latex, pos) => editMathNode(kind, latex, pos)),
    ],
    // Older lessons stored equations as raw \[ … \] text: show them as equations (saved on next edit).
    content: upgradeMathTextInHtml(value),
    editable: !disabled,
    onUpdate: ({ editor }) => {
      const html = editor.getHTML();
      isInternalUpdate.current = true;
      onChange(html === "<p></p>" ? "" : html);
    },
    editorProps: {
      // Strip non-standard HTML attributes that external editors (web pages, Google Docs, Word, etc.)
      // add to elements. Without this, unknown attributes like containerstyle/wrapperstyle render
      // as visible raw text in the TipTap editor area.
      transformPastedHTML: normalizeEditorPaste,
      transformPastedText: mergeEmojiOnlyPlainTextLines,
      handlePaste: (view, event) => {
        const pastedHtml = event.clipboardData?.getData("text/html") ?? "";
        const pastedText = event.clipboardData?.getData("text/plain") ?? "";
        // Equation pictures (Wikipedia, CodeCogs, Docs…) are turned into editable math by the
        // normalizer, so only real pictures count as images from here on.
        const normalizedPastedHtml = pastedHtml ? normalizeEditorPaste(pastedHtml) : "";
        const hasImage = pastedHtmlHasRealImages(normalizedPastedHtml);
        const clipboardHasImageFile = Array.from(event.clipboardData?.items ?? []).some(item => item.type.startsWith("image/"));
        // Some apps also put a screenshot of the whole selection on the clipboard: when there is real
        // text or an equation, never let that picture replace the editable content.
        const htmlHasContent = pastedHtmlHasContent(normalizedPastedHtml) || Boolean(pastedText.trim() && !hasImage && pastedHtml);
        // AI chat answers (ChatGPT etc.): rebuild LaTeX equations from the plain-text copy when the
        // HTML copy lost them. HTML that still carries KaTeX/MathML source goes through transformPastedHTML.
        if (shouldUsePlainTextMathPaste({ pastedHtml, pastedText, hasImage })) {
          event.preventDefault();
          const container = document.createElement("div");
          container.innerHTML = pastedMathTextToHtml(pastedText);
          const slice = PmDOMParser.fromSchema(view.state.schema).parseSlice(container);
          view.dispatch(view.state.tr.replaceSelection(slice).scrollIntoView());
          return true;
        }
        if (shouldFallbackToPlainTextEmojiPaste({ pastedHtml, pastedText, hasImage })) {
          event.preventDefault();
          const container = document.createElement("div");
          container.innerHTML = plainTextToPasteHtml(pastedText);
          const slice = PmDOMParser.fromSchema(view.state.schema).parseSlice(container, { preserveWhitespace: true });
          view.dispatch(view.state.tr.replaceSelection(slice));
          return true;
        }
        // Pasted images (ChatGPT, web pages, base64): copy them into our own storage so they never
        // break when the source link expires. A lone copied image with file bytes uses the upload below.
        const hasRemoteImage = /<img\b[^>]*\bsrc=["']https?:\/\//i.test(normalizedPastedHtml);
        const hasDataImage = /<img\b[^>]*\bsrc=["']data:image/i.test(normalizedPastedHtml);
        if (hasDataImage || (hasRemoteImage && (!clipboardHasImageFile || htmlHasContent))) {
          event.preventDefault();
          const normalizedHtml = normalizedPastedHtml;
          const toastId = toast.loading("Copying pasted images to your storage...");
          fetch("/api/rehost-pasted-images", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ html: normalizedHtml, context: "rich-text" }),
          })
            .then(r => r.ok ? r.json() : r.json().then(e => Promise.reject(new Error(e.error || "Upload failed"))))
            .then(({ html, failed }: { html: string; failed?: number }) => {
              editorRef.current?.chain().focus().insertContent(html).run();
              if (failed) toast.warning(`${failed} image(s) couldn't be copied and still link to the original site. In ChatGPT, right-click the image, choose Copy image, and paste it here.`, { id: toastId, duration: 10000 });
              else toast.success("Images saved to your storage", { id: toastId });
            })
            .catch((err: any) => {
              editorRef.current?.chain().focus().insertContent(normalizedHtml).run();
              toast.error(`Images couldn't be copied (${err.message}). They still link to the original site.`, { id: toastId });
            });
          return true;
        }
        const items = event.clipboardData?.items;
        if (!items || htmlHasContent) return false;
        for (const item of Array.from(items)) {
          if (item.type.startsWith("image/")) {
            event.preventDefault();
            const file = item.getAsFile();
            if (!file) return true;
            const fd = new FormData();
            fd.append("file", file);
            toast.info("Uploading pasted image...");
            fetch("/api/upload-course-image", { method: "POST", credentials: "include", body: fd })
              .then(r => r.ok ? r.json() : r.json().then(e => Promise.reject(new Error(e.error || "Upload failed"))))
              .then(({ url }) => {
                view.dispatch(view.state.tr.replaceSelectionWith(
                  view.state.schema.nodes.image.create({ src: url, alt: file.name || "pasted image" })
                ));
                toast.success("Image uploaded");
              })
              .catch((err: any) => toast.error(`Image upload failed: ${err.message}`));
            return true;
          }
        }
        return false;
      },
      handleDrop: (view, event) => {
        const files = event.dataTransfer?.files;
        if (!files || files.length === 0) return false;
        const file = files[0];
        if (!file.type.startsWith("image/")) return false;
        event.preventDefault();
        const fd = new FormData();
        fd.append("file", file);
        toast.info("Uploading dropped image...");
        const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ?? view.state.selection.from;
        fetch("/api/upload-course-image", { method: "POST", credentials: "include", body: fd })
          .then(r => r.ok ? r.json() : r.json().then(e => Promise.reject(new Error(e.error || "Upload failed"))))
          .then(({ url }) => {
            const node = view.state.schema.nodes.image.create({ src: url, alt: file.name || "dropped image" });
            view.dispatch(view.state.tr.insert(pos, node));
            toast.success("Image uploaded");
          })
          .catch((err: any) => toast.error(`Image upload failed: ${err.message}`));
        return true;
      },
    },
  });

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  // Track whether the last value change came from the editor itself
  const isInternalUpdate = useRef(false);

  // Sync external value changes (only when value was set from outside, not from onUpdate)
  useEffect(() => {
    if (!editor) return;
    const current = editor.getHTML();
    const normalised = current === "<p></p>" ? "" : current;
    if (isInternalUpdate.current) {
      isInternalUpdate.current = false;
      // Only skip if the editor already has the correct content (no-op update)
      if (normalised === value || (normalised === "" && !value)) return;
    }
    if (normalised !== value) {
      editor.commands.setContent(upgradeMathTextInHtml(value || ""), { emitUpdate: false });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, editor]);

  // Sync editable flag
  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!disabled);
  }, [disabled, editor]);

  const insertImage = useCallback(() => {
    if (!editor || !imageUrl.trim()) return;
    editor.chain().focus().setImage({ src: imageUrl.trim(), alt: imageAlt.trim() || undefined }).run();
    setImageUrl(""); setImageAlt(""); setImageDialogOpen(false);
  }, [editor, imageUrl, imageAlt]);

  const insertImageFile = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editor) return;
    e.target.value = "";
    // Upload to S3 instead of embedding base64 (which freezes the editor for large images)
    const fd = new FormData();
    fd.append("file", file);
    try {
      toast.info("Uploading image...");
      const res = await fetch("/api/upload-course-image", { method: "POST", credentials: "include", body: fd });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Upload failed");
      }
      const { url } = await res.json();
      editor.chain().focus().setImage({ src: url, alt: file.name }).run();
      toast.success("Image uploaded");
    } catch (err: any) {
      toast.error(`Image upload failed: ${err.message}`);
    }
  }, [editor]);

  const insertVideo = useCallback(() => {
    if (!editor || !videoUrl.trim()) return;
    editor.chain().focus().setYoutubeVideo({ src: videoUrl.trim() }).run();
    setVideoUrl(""); setVideoDialogOpen(false);
  }, [editor, videoUrl]);

  const handleVideoFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setVideoUploadFile(file);
    setVideoUploadDialogOpen(true);
    e.target.value = "";
  }, []);

  const handleVideoUpload = useCallback(async () => {
    if (!videoUploadFile || !editor) return;
    setVideoUploading(true);
    setVideoUploadProgress(0);
    try {
      const s3Url = await uploadVideoToMediaRepo(videoUploadFile, setVideoUploadProgress);
      // Insert native <video> node into editor
      editor.chain().focus().insertContent({
        type: "video",
        attrs: { src: s3Url, controls: true, width: "100%" },
      }).run();
      toast.success("Video uploaded and saved to Media Repository");
      setVideoUploadDialogOpen(false);
      setVideoUploadFile(null);
      setVideoUploadProgress(0);
    } catch (err: any) {
      toast.error(`Video upload failed: ${err.message}`);
    } finally {
      setVideoUploading(false);
    }
  }, [videoUploadFile, editor]);

  const insertHtml = useCallback(() => {
    if (!editor || !rawHtml.trim()) return;
    editor.chain().focus().insertContent(rawHtml.trim()).run();
    setRawHtml(""); setHtmlDialogOpen(false);
  }, [editor, rawHtml]);

  const insertLink = useCallback(() => {
    if (!editor) return;
    if (!linkUrl.trim()) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
    } else {
      editor.chain().focus().extendMarkRange("link").setLink({ href: normalizeAuthoredLink(linkUrl.trim()) }).run();
    }
    setLinkUrl(""); setLinkDialogOpen(false);
  }, [editor, linkUrl]);

  const insertCtaButton = useCallback(() => {
    if (!editor || !ctaText.trim()) return;
    const padding = ctaSize === "sm" ? "8px 18px" : ctaSize === "lg" ? "16px 36px" : "12px 28px";
    const fontSize = ctaSize === "sm" ? "13px" : ctaSize === "lg" ? "18px" : "15px";
    const display = ctaFullWidth ? "block" : "inline-block";
    const width = ctaFullWidth ? "100%" : "auto";
    const buttonStyle = `display:${display};width:${width};text-align:center;padding:${padding};background-color:${ctaBgColor};color:${ctaTextColor};border-radius:8px;font-weight:700;font-size:${fontSize};text-decoration:none;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,0.12);`;
    // Insert as a CtaButtonNode to preserve all data-* attributes through TipTap's serialization
    editor.chain().focus().insertContent({
      type: "ctaButton",
      attrs: {
        label: ctaText.trim(),
        buttonStyle,
        action: ctaAction,
        link: ctaAction === "url" ? (normalizeAuthoredLink(ctaUrl.trim()) || "#") : null,
        email: ctaAction === "send_email" ? ctaEmail.trim() : null,
        phone: ctaAction === "phone" ? ctaPhone.trim() : null,
        anchor: ctaAction === "scroll_to_section" ? ctaAnchor.trim() : null,
        popup: ctaAction === "open_popup" ? normalizeAuthoredLink(ctaPopup.trim()) : null,
        download: ctaAction === "download_file" ? normalizeAuthoredLink(ctaDownload.trim()) : null,
        checkoutType: ctaAction === "direct_checkout" ? ctaCheckoutProductType : null,
        checkoutId: ctaAction === "direct_checkout" ? (ctaCheckoutProductId ?? null) : null,
        pricingOption: ctaAction === "pricing_option" ? (ctaPricingOptionId ?? null) : null,
      },
    }).run();
    setCtaDialogOpen(false);
  }, [editor, ctaText, ctaAction, ctaUrl, ctaEmail, ctaPhone, ctaAnchor, ctaPopup, ctaDownload, ctaCheckoutProductType, ctaCheckoutProductId, ctaPricingOptionId, ctaBgColor, ctaTextColor, ctaSize, ctaFullWidth]);

  // Image alignment using wrapperStyle (supported by tiptap-extension-resize-image)
  const setImageAlign = (align: string) => {
    if (!editor) return;
    const { state } = editor;
    const { from } = state.selection;
    let found = false;
    state.doc.nodesBetween(Math.max(0, from - 1), Math.min(state.doc.content.size, from + 1), (node) => {
      if (found) return false;
      if (node.type.name === "image" || node.type.name === "imageResize") {
        found = true;
        const current = (node.attrs.wrapperStyle ?? "") as string;
        const isActive = current.includes(`data-align:${align}`);
        let wrapperStyle: string;
        if (isActive) {
          // Toggle off — reset to default block display
          wrapperStyle = "display: block; margin: 0;";
        } else if (align === "float-left") {
          wrapperStyle = "display: block; float: left; margin: 0 16px 8px 0; data-align:float-left";
        } else if (align === "float-right") {
          wrapperStyle = "display: block; float: right; margin: 0 0 8px 16px; data-align:float-right";
        } else if (align === "center") {
          wrapperStyle = "display: flex; justify-content: center; margin: 0 auto; data-align:center";
        } else if (align === "left") {
          wrapperStyle = "display: block; margin-right: auto; data-align:left";
        } else if (align === "right") {
          wrapperStyle = "display: block; margin-left: auto; data-align:right";
        } else {
          wrapperStyle = "display: block; margin: 0;";
        }
        editor.chain().focus().updateAttributes(node.type.name, { wrapperStyle }).run();
        return false;
      }
    });
  };

  const getImageAlign = (): string => {
    if (!editor) return "";
    const { state } = editor;
    const { from } = state.selection;
    let align = "";
    state.doc.nodesBetween(Math.max(0, from - 1), Math.min(state.doc.content.size, from + 1), (node) => {
      if (node.type.name === "image" || node.type.name === "imageResize") {
        const ws = (node.attrs.wrapperStyle ?? "") as string;
        const match = ws.match(/data-align:(\S+)/);
        if (match) align = match[1];
        return false;
      }
    });
    return align;
  };

  // Legacy class-based alignment (kept for backward compat with existing content)
  const setImageClass = (cls: string) => setImageAlign(cls);
  const getImageClass = (): string => getImageAlign();

  const fontState = useEditorState({
    editor,
    selector: ({ editor: ed }) => {
      const attrs = ed?.getAttributes("textStyle") ?? {};
      return { fontFamily: (attrs.fontFamily as string) || "", fontSize: (attrs.fontSize as string) || "" };
    },
  }) ?? { fontFamily: "", fontSize: "" };

  if (!editor) return null;

  const currentFontKey = fontKey(fontState.fontFamily);
  const currentFont = RICH_TEXT_FONT_FAMILIES.find(f => fontKey(f.value) === currentFontKey);
  const currentSize = fontState.fontSize;

  return (
    <div
      className={cn(
        "rich-text-editor border border-gray-200 rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-[#149096]/30 focus-within:border-[#149096] transition-all",
        disabled && "opacity-60 pointer-events-none bg-gray-50",
        className,
      )}
    >
      {/* Sticky Toolbar */}
      {!disabled && (
        <div className="sticky top-0 z-10 bg-white border-b border-gray-100 px-2 py-1.5 flex flex-wrap items-center gap-0.5 shadow-sm">
          {/* Undo / Redo */}
          <ToolbarBtn title="Undo (Ctrl+Z)" onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()}>
            <Undo className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Redo (Ctrl+Shift+Z)" onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()}>
            <Redo className="w-3.5 h-3.5" />
          </ToolbarBtn>

          <Sep />

          {/* Headings */}
          <ToolbarBtn title="Heading 1" active={editor.isActive("heading", { level: 1 })} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}>
            <Heading1 className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Heading 2" active={editor.isActive("heading", { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>
            <Heading2 className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Heading 3" active={editor.isActive("heading", { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>
            <Heading3 className="w-3.5 h-3.5" />
          </ToolbarBtn>

          <Sep />

          {/* Font family and size (applied to the selected text) */}
          <select
            title="Font"
            aria-label="Font"
            value={currentFont ? currentFont.value : (fontState.fontFamily || "")}
            onChange={(e) => {
              const v = e.target.value;
              if (v) editor.chain().focus().setFontFamily(v).run();
              else editor.chain().focus().unsetFontFamily().run();
            }}
            className="h-7 max-w-[8.5rem] text-xs border border-gray-200 rounded px-1 bg-white text-gray-700 hover:border-gray-300 cursor-pointer"
          >
            <option value="">Default font</option>
            {fontState.fontFamily && !currentFont && (
              <option value={fontState.fontFamily}>{fontState.fontFamily.split(",")[0].replace(/['"]/g, "")}</option>
            )}
            {RICH_TEXT_FONT_FAMILIES.map(f => (
              <option key={f.label} value={f.value} style={{ fontFamily: f.value }}>{f.label}</option>
            ))}
          </select>
          <select
            title="Font size"
            aria-label="Font size"
            value={currentSize}
            onChange={(e) => {
              const v = e.target.value;
              if (v) editor.chain().focus().setFontSize(v).run();
              else editor.chain().focus().unsetFontSize().run();
            }}
            className="h-7 w-[4.5rem] text-xs border border-gray-200 rounded px-1 ml-0.5 bg-white text-gray-700 hover:border-gray-300 cursor-pointer"
          >
            <option value="">Size</option>
            {currentSize && !RICH_TEXT_FONT_SIZES.includes(currentSize) && (
              <option value={currentSize}>{currentSize.replace(/px$/, "")}</option>
            )}
            {RICH_TEXT_FONT_SIZES.map(size => (
              <option key={size} value={size}>{size.replace(/px$/, "")}</option>
            ))}
          </select>

          <Sep />

          {/* Text style */}
          <ToolbarBtn title="Bold (Ctrl+B)" active={editor.isActive("bold")} onClick={toggleBoldWithMath}>
            <Bold className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Italic (Ctrl+I)" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}>
            <Italic className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Underline (Ctrl+U)" active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}>
            <UnderlineIcon className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Strikethrough" active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()}>
            <Strikethrough className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Inline code" active={editor.isActive("code")} onClick={() => editor.chain().focus().toggleCode().run()}>
            <Code2 className="w-3.5 h-3.5" />
          </ToolbarBtn>

          {/* Color picker */}
          <div className="relative">
            <ToolbarBtn title="Text color" onClick={() => setColorPickerOpen(p => !p)}>
              <Palette className="w-3.5 h-3.5" />
            </ToolbarBtn>
            {colorPickerOpen && (
              <div className="absolute top-8 left-0 z-50 p-3 bg-white border border-gray-200 rounded-xl shadow-lg w-48">
                <div className="flex flex-wrap gap-1 mb-2">
                  {TEXT_COLORS.map(color => (
                    <button
                      key={color}
                      type="button"
                      title={color}
                      className="w-6 h-6 rounded border border-gray-200 hover:scale-110 transition-transform"
                      style={{ background: color }}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setColorWithMath(color);
                        setColorPickerOpen(false);
                      }}
                    />
                  ))}
                </div>
                <div className="border-t border-gray-100 pt-2 mt-1">
                  <label className="text-xs text-gray-500 block mb-1">Custom color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={customColor}
                      onChange={(e) => setCustomColor(e.target.value)}
                      className="w-8 h-8 rounded border border-gray-200 cursor-pointer p-0"
                    />
                    <input
                      type="text"
                      value={customColor}
                      onChange={(e) => setCustomColor(e.target.value)}
                      className="flex-1 h-7 text-xs border border-gray-200 rounded px-2 font-mono"
                      placeholder="#149096"
                    />
                  </div>
                  <button
                    type="button"
                    className="w-full mt-2 h-7 text-xs font-medium rounded text-white"
                    style={{ backgroundColor: customColor }}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setColorWithMath(customColor);
                      setColorPickerOpen(false);
                    }}
                  >
                    Apply
                  </button>
                </div>
                <button type="button" className="w-full text-xs text-gray-400 hover:text-gray-600 mt-2"
                  onMouseDown={(e) => { e.preventDefault(); setColorWithMath(null); setColorPickerOpen(false); }}>
                  Reset color
                </button>
              </div>
            )}
          </div>

          <Sep />

          {/* Alignment */}
          <ToolbarBtn title="Align left" active={editor.isActive({ textAlign: "left" })} onClick={() => editor.chain().focus().setTextAlign("left").run()}>
            <AlignLeft className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Align center" active={editor.isActive({ textAlign: "center" })} onClick={() => editor.chain().focus().setTextAlign("center").run()}>
            <AlignCenter className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Align right" active={editor.isActive({ textAlign: "right" })} onClick={() => editor.chain().focus().setTextAlign("right").run()}>
            <AlignRight className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Justify" active={editor.isActive({ textAlign: "justify" })} onClick={() => editor.chain().focus().setTextAlign("justify").run()}>
            <AlignJustify className="w-3.5 h-3.5" />
          </ToolbarBtn>

          <Sep />

          {/* Lists */}
          <ToolbarBtn title="Bullet list" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}>
            <List className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Numbered list" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
            <ListOrdered className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Blockquote" active={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()}>
            <Quote className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Horizontal rule" onClick={() => editor.chain().focus().setHorizontalRule().run()}>
            <Minus className="w-3.5 h-3.5" />
          </ToolbarBtn>

          <Sep />

          {/* Link */}
          <ToolbarBtn title="Insert / edit link" active={editor.isActive("link")}
            onClick={() => { setLinkUrl(editor.getAttributes("link").href ?? ""); setLinkDialogOpen(true); }}>
            <LinkIcon className="w-3.5 h-3.5" />
          </ToolbarBtn>

          {/* Image */}
          <ToolbarBtn title="Insert image" onClick={() => setImageDialogOpen(true)}>
            <ImageIcon className="w-3.5 h-3.5" />
          </ToolbarBtn>

          {/* Image alignment / float — active when image is selected */}
          <ToolbarBtn title="Image: align left (block)" active={getImageClass() === "align-left"} onClick={() => setImageClass("align-left")}>
            <AlignLeft className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Image: center" active={getImageClass() === "align-center"} onClick={() => setImageClass("align-center")}>
            <AlignCenter className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Image: align right (block)" active={getImageClass() === "align-right"} onClick={() => setImageClass("align-right")}>
            <AlignRight className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Image: float left (text wraps right)" active={getImageClass() === "float-left"} onClick={() => setImageClass("float-left")}>
            <MoveLeft className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Image: float right (text wraps left)" active={getImageClass() === "float-right"} onClick={() => setImageClass("float-right")}>
            <MoveRight className="w-3.5 h-3.5" />
          </ToolbarBtn>

          {/* Media Style (border, shadow, radius, margin) */}
          <div className="relative">
            <ToolbarBtn title="Image/video style (border, shadow, radius, margin)" onClick={() => setMediaStyleOpen(p => !p)}>
              <WrapText className="w-3.5 h-3.5" />
            </ToolbarBtn>
            {mediaStyleOpen && (
              <MediaStylePanel editor={editor} onClose={() => setMediaStyleOpen(false)} />
            )}
          </div>

          {/* Video Upload (direct file) */}
          <ToolbarBtn title="Upload video file (saved to Media Repository)" onClick={() => videoFileInputRef.current?.click()}>
            <Video className="w-3.5 h-3.5" />
          </ToolbarBtn>

          {/* YouTube / URL embed */}
          <ToolbarBtn title="Embed YouTube / video URL" onClick={() => setVideoDialogOpen(true)}>
            <YoutubeIcon className="w-3.5 h-3.5" />
          </ToolbarBtn>

          {/* CTA Button */}
          <ToolbarBtn title="Insert CTA button" onClick={() => { setCtaText("Click Here"); setCtaUrl(""); setCtaBgColor("#149096"); setCtaTextColor("#ffffff"); setCtaSize("md"); setCtaFullWidth(false); setCtaDialogOpen(true); }}>
            <MousePointerClick className="w-3.5 h-3.5" />
          </ToolbarBtn>

          {/* Raw HTML */}
          <ToolbarBtn title="Insert raw HTML code" onClick={() => setHtmlDialogOpen(true)}>
            <FileCode className="w-3.5 h-3.5" />
          </ToolbarBtn>

          <Sep />

          {/* Table */}
          <div className="relative">
            <ToolbarBtn title="Table" active={editor.isActive("table")} onClick={() => setTableMenuOpen(p => !p)}>
              <TableIcon className="w-3.5 h-3.5" />
            </ToolbarBtn>
            {tableMenuOpen && (
              <div className="absolute top-9 left-0 z-50 bg-white border border-gray-200 rounded-xl shadow-xl p-3 w-72" onMouseLeave={() => setTableMenuOpen(false)}>
                {!editor.isActive("table") ? (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-gray-600 mb-2">Insert Table</p>
                    <div className="flex items-center gap-2">
                      <div className="flex-1">
                        <label className="text-xs text-gray-500">Rows</label>
                        <input type="number" min={1} max={20} value={tableRows} onChange={e => setTableRows(parseInt(e.target.value)||3)}
                          className="w-full h-7 text-sm border border-gray-200 rounded px-2 mt-0.5" />
                      </div>
                      <div className="flex-1">
                        <label className="text-xs text-gray-500">Columns</label>
                        <input type="number" min={1} max={20} value={tableCols} onChange={e => setTableCols(parseInt(e.target.value)||3)}
                          className="w-full h-7 text-sm border border-gray-200 rounded px-2 mt-0.5" />
                      </div>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-gray-600 cursor-pointer">
                      <input type="checkbox" id="table-header-row" defaultChecked className="rounded" />
                      Header row
                    </label>
                    <button type="button" className="w-full py-1.5 text-sm font-medium text-white rounded-lg bg-[var(--org-primary)] hover:brightness-90"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        const withHeader = (document.getElementById("table-header-row") as HTMLInputElement)?.checked ?? true;
                        editor.chain().focus().insertTable({ rows: tableRows, cols: tableCols, withHeaderRow: withHeader }).run();
                        setTableMenuOpen(false);
                      }}>Insert Table</button>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-gray-600 mb-2">Table Actions</p>

                    {/* ── Border visibility toggle ── */}
                    {(() => {
                      const isBorderless = editor.isActive("table") &&
                        (editor.getAttributes("table") as any)?.borderless === true;
                      return (
                        <button type="button"
                          className={`w-full text-left px-2 py-1.5 text-xs rounded flex items-center gap-2 ${
                            isBorderless
                              ? "bg-[color:color-mix(in_srgb,var(--org-primary)_8%,transparent)] text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_14%,transparent)]"
                              : "hover:bg-gray-50 text-gray-700"
                          }`}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            editor.chain().focus().updateAttributes("table", { borderless: !isBorderless }).run();
                          }}>
                          {isBorderless
                            ? <><Eye className="w-3.5 h-3.5" /> Show borders</>
                            : <><EyeOff className="w-3.5 h-3.5" /> Hide borders</>}
                        </button>
                      );
                    })()}

                    <div className="border-t border-gray-100 my-1" />

                    {/* ── Cell shading ── */}
                    <div className="px-2 py-1.5 space-y-2">
                      <p className="text-xs font-semibold text-gray-600 flex items-center gap-1.5">
                        <Pipette className="w-3.5 h-3.5" /> Cell shading
                      </p>
                      {/* Quick shading presets */}
                      <div className="flex flex-wrap gap-1">
                        {[
                          { label: "None", bg: null },
                          { label: "Light gray", bg: "#f3f4f6" },
                          { label: "Organization tint", bg: "color-mix(in srgb, var(--org-primary) 8%, transparent)" },
                          { label: "Blue tint", bg: "#eff6ff" },
                          { label: "Yellow tint", bg: "#fefce8" },
                          { label: "Pink tint", bg: "#fdf2f8" },
                        ].map(({ label, bg }) => (
                          <button
                            key={label}
                            type="button"
                            title={label}
                            className="w-6 h-6 rounded border border-gray-300 hover:scale-110 transition-transform"
                            style={{ background: bg ?? "#ffffff", outline: bg === null ? "2px dashed #d1d5db" : undefined }}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              editor.chain().focus().setCellAttribute("backgroundColor", bg).run();
                            }}
                          />
                        ))}
                      </div>
                      {/* Custom color picker */}
                      <div className="flex items-center gap-2">
                        <input type="color" value={cellBgColor} onChange={e => setCellBgColor(e.target.value)}
                          className="w-7 h-7 rounded border border-gray-200 cursor-pointer p-0" title="Custom cell background" />
                        <button type="button" className="flex-1 h-7 text-xs font-medium text-white rounded bg-[var(--org-primary)] hover:brightness-90"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            editor.chain().focus().setCellAttribute("backgroundColor", cellBgColor).run();
                          }}>Apply custom</button>
                      </div>
                    </div>

                    {/* ── Cell border color ── */}
                    <div className="px-2 py-1.5 space-y-1.5">
                      <p className="text-xs font-semibold text-gray-600">Cell border color</p>
                      <div className="flex flex-wrap gap-1">
                        {[
                          { label: "Default", color: "#d1d5db" },
                          { label: "Dark", color: "#374151" },
                          { label: "Organization", color: "var(--org-primary)" },
                          { label: "Blue", color: "#3b82f6" },
                          { label: "None", color: "transparent" },
                        ].map(({ label, color }) => (
                          <button
                            key={label}
                            type="button"
                            title={label}
                            className="w-6 h-6 rounded border border-gray-300 hover:scale-110 transition-transform"
                            style={{ background: color === "transparent" ? "#ffffff" : color, outline: color === "transparent" ? "2px dashed #d1d5db" : undefined }}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              const val = color === "transparent" ? null : color;
                              editor.chain().focus().setCellAttribute("borderColor", val).run();
                            }}
                          />
                        ))}
                      </div>
                      <div className="flex items-center gap-2">
                        <input type="color" value={cellBorderColor} onChange={e => setCellBorderColor(e.target.value)}
                          className="w-7 h-7 rounded border border-gray-200 cursor-pointer p-0" title="Custom border color" />
                        <button type="button" className="flex-1 h-7 text-xs font-medium text-white rounded bg-[var(--org-primary)] hover:brightness-90"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            editor.chain().focus().setCellAttribute("borderColor", cellBorderColor).run();
                          }}>Apply</button>
                      </div>
                    </div>

                    <div className="border-t border-gray-100 my-1" />

                    <button type="button" className="w-full text-left px-2 py-1.5 text-xs rounded hover:bg-gray-50 flex items-center gap-2"
                      onMouseDown={(e) => { e.preventDefault(); editor.chain().focus().addRowAfter().run(); setTableMenuOpen(false); }}>
                      <Rows3 className="w-3.5 h-3.5 text-gray-500" /> Add row below
                    </button>
                    <button type="button" className="w-full text-left px-2 py-1.5 text-xs rounded hover:bg-gray-50 flex items-center gap-2"
                      onMouseDown={(e) => { e.preventDefault(); editor.chain().focus().addRowBefore().run(); setTableMenuOpen(false); }}>
                      <Rows3 className="w-3.5 h-3.5 text-gray-500" /> Add row above
                    </button>
                    <button type="button" className="w-full text-left px-2 py-1.5 text-xs rounded hover:bg-gray-50 flex items-center gap-2"
                      onMouseDown={(e) => { e.preventDefault(); editor.chain().focus().deleteRow().run(); setTableMenuOpen(false); }}>
                      <TrashIcon className="w-3.5 h-3.5 text-red-400" /> Delete row
                    </button>
                    <div className="border-t border-gray-100 my-1" />
                    <button type="button" className="w-full text-left px-2 py-1.5 text-xs rounded hover:bg-gray-50 flex items-center gap-2"
                      onMouseDown={(e) => { e.preventDefault(); editor.chain().focus().addColumnAfter().run(); setTableMenuOpen(false); }}>
                      <Columns3 className="w-3.5 h-3.5 text-gray-500" /> Add column right
                    </button>
                    <button type="button" className="w-full text-left px-2 py-1.5 text-xs rounded hover:bg-gray-50 flex items-center gap-2"
                      onMouseDown={(e) => { e.preventDefault(); editor.chain().focus().addColumnBefore().run(); setTableMenuOpen(false); }}>
                      <Columns3 className="w-3.5 h-3.5 text-gray-500" /> Add column left
                    </button>
                    <button type="button" className="w-full text-left px-2 py-1.5 text-xs rounded hover:bg-gray-50 flex items-center gap-2"
                      onMouseDown={(e) => { e.preventDefault(); editor.chain().focus().deleteColumn().run(); setTableMenuOpen(false); }}>
                      <TrashIcon className="w-3.5 h-3.5 text-red-400" /> Delete column
                    </button>
                    <div className="border-t border-gray-100 my-1" />
                    <button type="button" className="w-full text-left px-2 py-1.5 text-xs rounded hover:bg-gray-50 flex items-center gap-2"
                      onMouseDown={(e) => { e.preventDefault(); editor.chain().focus().mergeCells().run(); setTableMenuOpen(false); }}>
                      <Merge className="w-3.5 h-3.5 text-gray-500" /> Merge cells
                    </button>
                    <button type="button" className="w-full text-left px-2 py-1.5 text-xs rounded hover:bg-gray-50 flex items-center gap-2"
                      onMouseDown={(e) => { e.preventDefault(); editor.chain().focus().splitCell().run(); setTableMenuOpen(false); }}>
                      <Split className="w-3.5 h-3.5 text-gray-500" /> Split cell
                    </button>
                    <button type="button" className="w-full text-left px-2 py-1.5 text-xs rounded hover:bg-gray-50 flex items-center gap-2"
                      onMouseDown={(e) => { e.preventDefault(); editor.chain().focus().toggleHeaderRow().run(); setTableMenuOpen(false); }}>
                      <Rows3 className="w-3.5 h-3.5 text-gray-500" /> Toggle header row
                    </button>
                    <button type="button" className="w-full text-left px-2 py-1.5 text-xs rounded hover:bg-gray-50 flex items-center gap-2"
                      onMouseDown={(e) => { e.preventDefault(); editor.chain().focus().toggleHeaderColumn().run(); setTableMenuOpen(false); }}>
                      <Columns3 className="w-3.5 h-3.5 text-gray-500" /> Toggle header column
                    </button>
                    <div className="border-t border-gray-100 my-1" />
                    <button type="button" className="w-full text-left px-2 py-1.5 text-xs rounded hover:bg-red-50 text-red-500 flex items-center gap-2"
                      onMouseDown={(e) => { e.preventDefault(); editor.chain().focus().deleteTable().run(); setTableMenuOpen(false); }}>
                      <TrashIcon className="w-3.5 h-3.5" /> Delete table
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <Sep />

          {/* Math / Formula */}
          <ToolbarBtn
            title="Insert math equation (LaTeX). Click an equation to format it, double-click to edit it."
            active={editor.isActive("math")}
            onClick={() => {
              const latex = window.prompt("Enter a LaTeX equation (e.g. \\frac{a}{b})", "\\frac{a}{b}");
              if (latex?.trim()) editor.chain().focus().insertBlockMath({ latex: normalizeLatex(latex) }).run();
            }}
          >
            <span className="font-serif font-bold text-xs leading-none select-none" style={{ fontFamily: 'Georgia, serif', letterSpacing: '-0.5px' }}>∑</span>
          </ToolbarBtn>

          <Sep />

          {/* Emoji Picker */}
          <div className="relative">
            <ToolbarBtn title="Insert emoji" onClick={() => setEmojiPickerOpen(p => !p)}>
              <Smile className="w-3.5 h-3.5" />
            </ToolbarBtn>
            {emojiPickerOpen && (
              <div className="absolute bottom-full right-0 mb-1 z-50 shadow-xl rounded-xl overflow-hidden" style={{ minWidth: 320 }}>
                <Picker
                  data={data}
                  onEmojiSelect={(emoji: any) => {
                    editor.chain().focus().insertContent(emoji.native).run();
                    setEmojiPickerOpen(false);
                  }}
                  theme="light"
                  previewPosition="none"
                  skinTonePosition="none"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Editor Content */}
      <EditorContent
        editor={editor}
        className="rte-content px-4 py-3 text-sm text-gray-800 focus:outline-none"
        style={{ height: editorHeight, minHeight, overflowY: "auto" }}
      />

      {/* Hidden file inputs */}
      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={insertImageFile} />
      <input ref={videoFileInputRef} type="file" accept="video/*" className="hidden" onChange={handleVideoFileSelect} />
      {/* Drag-to-resize handle */}
      {!disabled && (
        <div
          onMouseDown={handleResizeDragStart}
          className="flex items-center justify-center h-3 bg-gray-50 border-t border-gray-100 cursor-ns-resize hover:bg-[color:color-mix(in_srgb,var(--org-primary)_8%,transparent)] hover:border-[color:color-mix(in_srgb,var(--org-primary)_35%,transparent)] transition-colors group select-none"
          title="Drag to resize editor"
        >
          <div className="flex gap-0.5">
            <div className="w-5 h-0.5 rounded-full bg-gray-300 group-hover:bg-[var(--org-primary)] transition-colors" />
            <div className="w-5 h-0.5 rounded-full bg-gray-300 group-hover:bg-[var(--org-primary)] transition-colors" />
          </div>
        </div>
      )}

      {/* Scoped styles */}
      <style>{`
        .rte-content .tiptap { outline: none; }
        /* Emoji font fallbacks — ensures colored emoji render inline with text */
        .rte-content .tiptap,
        .rte-content .tiptap * { font-family: inherit, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"; }
        .rte-content .tiptap p,
        .rte-content .tiptap li,
        .rte-content .tiptap h1,
        .rte-content .tiptap h2,
        .rte-content .tiptap h3 { font-family: inherit; }
        .rte-content .tiptap p.is-editor-empty:first-child::before {
          content: attr(data-placeholder);
          float: left;
          color: #9ca3af;
          pointer-events: none;
          height: 0;
        }
        .rte-content .tiptap h1 { font-size: 1.25rem; font-weight: 800; margin: 0.75em 0 0.4em; color: #0e1e2e; }
        .rte-content .tiptap h2 { font-size: 1.05rem; font-weight: 700; margin: 0.6em 0 0.3em; color: #0e1e2e; }
        .rte-content .tiptap h3 { font-size: 0.95rem; font-weight: 600; margin: 0.5em 0 0.25em; color: #0e4a50; }
        .rte-content .tiptap ul { list-style: disc; padding-left: 1.4em; margin: 0.4em 0; }
        .rte-content .tiptap ol { list-style: decimal; padding-left: 1.4em; margin: 0.4em 0; }
        .rte-content .tiptap li { margin: 0.15em 0; }
        .rte-content .tiptap blockquote { border-left: 3px solid #149096; padding-left: 0.8em; color: #475569; font-style: italic; margin: 0.5em 0; }
        .rte-content .tiptap hr { border: none; border-top: 1px solid #e5e7eb; margin: 0.75em 0; }
        .rte-content .tiptap strong { font-weight: 700; }
        .rte-content .tiptap em { font-style: italic; }
        .rte-content .tiptap u { text-decoration: underline; }
        .rte-content .tiptap s { text-decoration: line-through; }
        .rte-content .tiptap p { margin: 0.3em 0; min-height: 1em; }
        /* Hard breaks (Shift+Enter) must be visible */
        .rte-content .tiptap br { display: block; content: ""; }
        /* Empty paragraphs used as spacers must show as a blank line */
        .rte-content .tiptap p:empty::after,
        .rte-content .tiptap p:has(br:only-child)::after { content: "\u00a0"; }
        .rte-content .tiptap a { color: #149096; text-decoration: underline; cursor: pointer; }
        /* CTA buttons inserted via Insert CTA Button dialog — rendered as styled spans, not links */
        .rte-content .tiptap [data-cta-btn] { display: inline-block; border-radius: 8px; font-weight: 700; cursor: pointer; box-shadow: 0 2px 8px rgba(0,0,0,0.12); text-decoration: none !important; color: inherit; }
        .rte-content .tiptap [data-cta-btn]:hover { opacity: 0.88; transition: opacity 0.15s; }
        .rte-content .tiptap code { background: #f3f4f6; border-radius: 3px; padding: 0.1em 0.3em; font-family: monospace; font-size: 0.85em; }
        .rte-content .tiptap img { max-width: 100%; border-radius: 8px; margin: 0.5em 0; display: block; }
        .rte-content .tiptap img.float-left { float: left; margin: 0.5em 1em 0.5em 0; display: inline; }
        .rte-content .tiptap img.float-right { float: right; margin: 0.5em 0 0.5em 1em; display: inline; }
        .rte-content .tiptap img.align-center { margin-left: auto; margin-right: auto; display: block; }
        .rte-content .tiptap img.align-left { margin-right: auto; display: block; }
        .rte-content .tiptap img.align-right { margin-left: auto; display: block; }
        /* Resize handle styles from tiptap-extension-resize-image */
        .rte-content .tiptap .image-resizer { display: inline-block; position: relative; }
        .rte-content .tiptap .image-resizer .resize-trigger { position: absolute; right: -5px; bottom: -5px; width: 12px; height: 12px; background: #149096; border-radius: 2px; cursor: se-resize; }
        /* Clearfix after floated images */
        .rte-content .tiptap p:has(img.float-left), .rte-content .tiptap p:has(img.float-right) { overflow: hidden; }
        .rte-content .tiptap iframe { max-width: 100%; border-radius: 8px; margin: 0.5em 0; }
        .rte-content .tiptap .youtube-embed { max-width: 100%; }
        .rte-content .tiptap video { max-width: 100%; border-radius: 8px; margin: 0.5em 0; }
        /* Table styles */
        .rte-content .tiptap table { border-collapse: collapse; width: 100%; margin: 0.75em 0; overflow: hidden; border-radius: 6px; }
        .rte-content .tiptap table td, .rte-content .tiptap table th { border: 1px solid #d1d5db; padding: 6px 10px; min-width: 60px; vertical-align: top; position: relative; }
        .rte-content .tiptap table th { background-color: #f0fdfa; font-weight: 600; color: #0e4a50; text-align: left; }
        .rte-content .tiptap table tr:nth-child(even) td { background-color: #f9fafb; }
        .rte-content .tiptap table .selectedCell:after { z-index: 2; position: absolute; content: ""; left: 0; right: 0; top: 0; bottom: 0; background: rgba(20,144,150,0.12); pointer-events: none; }
        .rte-content .tiptap table .column-resize-handle { position: absolute; right: -2px; top: 0; bottom: -2px; width: 4px; background-color: #149096; pointer-events: none; }
        /* Borderless table: hide all cell borders */
        .rte-content .tiptap table.table-borderless,
        .rte-content .tiptap table.table-borderless td,
        .rte-content .tiptap table.table-borderless th { border: none !important; }
        .rte-content .tiptap table.table-borderless th { background-color: transparent; color: inherit; }
        .rte-content .tiptap table.table-borderless tr:nth-child(even) td { background-color: transparent; }
        .rte-content .tableWrapper { overflow-x: auto; }
        .rte-content .resize-cursor { cursor: col-resize; }
        /* KaTeX math rendering inside TipTap editor */
        .rte-content .tiptap .math-node { display: inline-block; cursor: pointer; border-radius: 3px; padding: 0 2px; transition: background 0.1s; }
        .rte-content .tiptap .math-node:hover { background: rgba(20,144,150,0.08); }
        .rte-content .tiptap .math-node.ProseMirror-selectednode { background: rgba(20,144,150,0.18); outline: 2px solid #149096; }
        .rte-content .tiptap .math-node.math-block { display: block; text-align: center; margin: 0.75em 0; padding: 0.5em 0; }
        .rte-content .tiptap .tiptap-mathematics-render { border-radius: 3px; }
        .rte-content .tiptap .tiptap-mathematics-render--editable { cursor: pointer; }
        .rte-content .tiptap .tiptap-mathematics-render--editable:hover { background: rgba(20,144,150,0.08); }
        .rte-content .tiptap .ProseMirror-selectednode.tiptap-mathematics-render { background: rgba(20,144,150,0.18); outline: 2px solid #149096; }
        .rte-content .tiptap div[data-type="block-math"] { margin: 0.75em 0; overflow-x: auto; }
      `}</style>

      {/* ── Dialogs ── */}

      {/* Image Dialog */}
      <Dialog open={imageDialogOpen} onOpenChange={setImageDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ImageIcon className="w-5 h-5 text-[#149096]" /> Insert Image
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1.5">Image URL</label>
              <Input placeholder="https://example.com/image.jpg" value={imageUrl} onChange={e => setImageUrl(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") insertImage(); }} autoFocus />
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1 h-px bg-gray-100" />
              <span className="text-xs text-gray-400">or</span>
              <div className="flex-1 h-px bg-gray-100" />
            </div>
            <Button variant="outline" className="w-full gap-2 text-sm" onClick={() => fileInputRef.current?.click()}>
              <Upload className="w-4 h-4" /> Upload from device (base64 preview)
            </Button>
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1.5">Alt text (optional)</label>
              <Input placeholder="Describe the image for accessibility" value={imageAlt} onChange={e => setImageAlt(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setImageDialogOpen(false)}>Cancel</Button>
            <Button onClick={insertImage} disabled={!imageUrl.trim()} style={{ background: "#149096" }} className="text-white">
              Insert Image
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Video Upload Dialog */}
      <Dialog open={videoUploadDialogOpen} onOpenChange={(v) => { if (!videoUploading) { setVideoUploadDialogOpen(v); if (!v) setVideoUploadFile(null); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Video className="w-5 h-5 text-[#149096]" /> Upload Video
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {videoUploadFile && (
              <div className="p-3 bg-gray-50 rounded-lg border border-gray-200">
                <p className="text-sm font-medium text-gray-800 truncate">{videoUploadFile.name}</p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {(videoUploadFile.size / (1024 * 1024)).toFixed(1)} MB · {videoUploadFile.type || "video"}
                </p>
              </div>
            )}
            <div className="p-3 bg-[color:color-mix(in_srgb,var(--org-primary)_8%,transparent)] rounded-lg border border-[color:color-mix(in_srgb,var(--org-primary)_20%,transparent)] text-xs text-[var(--org-primary)] flex items-start gap-2">
              <Video className="w-4 h-4 mt-0.5 flex-shrink-0" />
              <span>This video will be automatically saved to the <strong>Media Repository</strong> and inserted inline as a playable video.</span>
            </div>
            {videoUploading && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-gray-500">
                  <span>Uploading…</span>
                  <span>{videoUploadProgress}%</span>
                </div>
                <Progress value={videoUploadProgress} className="h-2" />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setVideoUploadDialogOpen(false); setVideoUploadFile(null); }} disabled={videoUploading}>
              Cancel
            </Button>
            <Button
              onClick={handleVideoUpload}
              disabled={!videoUploadFile || videoUploading}
              style={{ background: "#149096" }}
              className="text-white gap-2"
            >
              {videoUploading ? (
                <><span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full inline-block" /> Uploading…</>
              ) : (
                <><Upload className="w-4 h-4" /> Upload & Insert</>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* YouTube / URL Video Dialog */}
      <Dialog open={videoDialogOpen} onOpenChange={setVideoDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <YoutubeIcon className="w-5 h-5 text-red-500" /> Embed Video URL
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1.5">YouTube or Video URL</label>
              <Input
                placeholder="https://www.youtube.com/watch?v=..."
                value={videoUrl}
                onChange={e => setVideoUrl(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") insertVideo(); }}
                autoFocus
              />
              <p className="text-xs text-gray-400 mt-1.5">Supports YouTube and direct video URLs. The video will be embedded as a responsive player.</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVideoDialogOpen(false)}>Cancel</Button>
            <Button onClick={insertVideo} disabled={!videoUrl.trim()} style={{ background: "#149096" }} className="text-white">
              Embed Video
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* HTML Insert Dialog */}
      <Dialog open={htmlDialogOpen} onOpenChange={setHtmlDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileCode className="w-5 h-5 text-[#149096]" /> Insert HTML Code
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-xs text-gray-500">
              Paste raw HTML to insert directly into the editor. Use this for custom embeds, iframes, tables, or complex layouts.
            </p>
            <textarea
              className="w-full min-h-[200px] font-mono text-xs border border-gray-200 rounded-lg p-3 resize-y focus:outline-none focus:ring-2 focus:ring-[#149096]/30 bg-gray-50"
              placeholder={`<iframe src="https://..." width="100%" height="400" frameborder="0"></iframe>\n\n<!-- or any valid HTML -->`}
              value={rawHtml}
              onChange={e => setRawHtml(e.target.value)}
              autoFocus
            />
            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-100 text-xs text-amber-700">
              ⚠ Only insert trusted HTML. Script tags and event handlers may be sanitized by the browser's security model.
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setHtmlDialogOpen(false)}>Cancel</Button>
            <Button onClick={insertHtml} disabled={!rawHtml.trim()} style={{ background: "#149096" }} className="text-white">
              Insert HTML
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CTA Button Dialog */}
      <Dialog open={ctaDialogOpen} onOpenChange={setCtaDialogOpen}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MousePointerClick className="w-5 h-5 text-[#149096]" /> Insert CTA Button
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {/* Button Text */}
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1.5">Button Text</label>
              <Input placeholder="Click Here" value={ctaText} onChange={e => setCtaText(e.target.value)} autoFocus />
            </div>

            {/* Action Type */}
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1.5">Button Action</label>
              <Select value={ctaAction} onValueChange={v => setCtaAction(v as RteCTAAction)}>
                <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.entries(RTE_CTA_ACTION_LABELS) as [RteCTAAction, string][]).map(([val, lbl]) => (
                    <SelectItem key={val} value={val}>{lbl}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Action-specific fields */}
            {ctaAction === "url" && (
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1.5">Link URL</label>
                <Input placeholder="https://example.com" value={ctaUrl} onChange={e => setCtaUrl(e.target.value)} />
              </div>
            )}
            {ctaAction === "send_email" && (
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1.5">Email Address</label>
                <Input placeholder="hello@example.com" value={ctaEmail} onChange={e => setCtaEmail(e.target.value)} />
              </div>
            )}
            {ctaAction === "phone" && (
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1.5">Phone Number</label>
                <Input placeholder="+1 (555) 000-0000" value={ctaPhone} onChange={e => setCtaPhone(e.target.value)} />
              </div>
            )}
            {ctaAction === "scroll_to_section" && (
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1.5">Section Anchor ID</label>
                <Input placeholder="e.g. pricing" value={ctaAnchor} onChange={e => setCtaAnchor(e.target.value)} />
                <p className="text-xs text-gray-400 mt-1">Add <code className="bg-gray-100 px-0.5 rounded">id="pricing"</code> to a section, then enter <code className="bg-gray-100 px-0.5 rounded">pricing</code> here.</p>
              </div>
            )}
            {ctaAction === "open_popup" && (
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1.5">Video / Popup URL or Embed Code</label>
                <Input placeholder="https://youtube.com/... or iframe code" value={ctaPopup} onChange={e => setCtaPopup(e.target.value)} />
                <p className="text-xs text-gray-400 mt-1">YouTube, Vimeo, Wistia URLs and iframe embed codes are supported.</p>
              </div>
            )}
            {ctaAction === "download_file" && (
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1.5">File URL</label>
                <Input placeholder="https://... (direct file URL)" value={ctaDownload} onChange={e => setCtaDownload(e.target.value)} />
                <p className="text-xs text-gray-400 mt-1">Triggers a file download when clicked. Use a direct link to a PDF, ZIP, etc.</p>
              </div>
            )}
            {ctaAction === "direct_checkout" && (
              <div className="bg-[color:color-mix(in_srgb,var(--org-primary)_8%,transparent)] border border-[color:color-mix(in_srgb,var(--org-primary)_35%,transparent)] rounded-lg p-3 space-y-2">
                <p className="text-xs text-[var(--org-primary)] font-medium">Opens checkout for the product below, or this page's own product if none is picked. Paid items go to Stripe; free items get free access.</p>
                <div>
                  <label className="text-xs text-gray-600 block mb-1">Product</label>
                  <select
                    value={ctaCheckoutProductId ? `${ctaCheckoutProductType}:${ctaCheckoutProductId}` : ""}
                    onChange={e => { const [type, id] = e.target.value.split(":"); setCtaCheckoutProductType(type || ""); setCtaCheckoutProductId(id ? Number(id) : null); }}
                    className="w-full h-8 text-sm rounded border border-gray-200 px-2"
                  >
                    <option value="">This page's product (default)</option>
                    {(productCatalog ?? []).map(p => (
                      <option key={`${p.type}:${p.id}`} value={`${p.type}:${p.id}`}>{p.name} ({p.type}) — ${Number(p.price).toFixed(2)}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}
            {ctaAction === "pricing_option" && (
              <div className="bg-[color:color-mix(in_srgb,var(--org-primary)_8%,transparent)] border border-[color:color-mix(in_srgb,var(--org-primary)_35%,transparent)] rounded-lg p-3 space-y-2">
                <p className="text-xs text-[var(--org-primary)] font-medium">Links directly to a specific pricing option checkout for this course.</p>
                {!courseId ? (
                  <p className="text-xs text-amber-600">Pricing option checkout is only available when editing a course landing page.</p>
                ) : (
                  <div>
                    <label className="text-xs text-gray-600 block mb-1">Pricing Option</label>
                    <select
                      value={ctaPricingOptionId ?? ""}
                      onChange={e => setCtaPricingOptionId(e.target.value ? Number(e.target.value) : null)}
                      className="w-full h-8 text-sm rounded border border-gray-200 px-2"
                    >
                      <option value="">-- Select pricing option --</option>
                      {(pricingOptions ?? []).map(opt => (
                        <option key={opt.id} value={opt.id}>{opt.label} — ${Number(opt.price).toFixed(2)}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {/* Appearance */}
            <div className="border-t border-gray-100 pt-3">
              <p className="text-xs font-semibold text-gray-500 mb-2 uppercase tracking-wide">Appearance</p>
              <div className="grid grid-cols-2 gap-3 mb-3">
                <div>
                  <label className="text-sm font-medium text-gray-700 block mb-1.5">Background Color</label>
                  <div className="flex items-center gap-2">
                    <input type="color" value={ctaBgColor} onChange={e => setCtaBgColor(e.target.value)} className="w-8 h-8 rounded border border-gray-200 cursor-pointer p-0" />
                    <Input value={ctaBgColor} onChange={e => setCtaBgColor(e.target.value)} className="h-8 text-xs font-mono" />
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700 block mb-1.5">Text Color</label>
                  <div className="flex items-center gap-2">
                    <input type="color" value={ctaTextColor} onChange={e => setCtaTextColor(e.target.value)} className="w-8 h-8 rounded border border-gray-200 cursor-pointer p-0" />
                    <Input value={ctaTextColor} onChange={e => setCtaTextColor(e.target.value)} className="h-8 text-xs font-mono" />
                  </div>
                </div>
              </div>
              <div className="mb-3">
                <label className="text-sm font-medium text-gray-700 block mb-1.5">Size</label>
                <div className="flex gap-2">
                  {(["sm", "md", "lg"] as const).map(s => (
                    <button key={s} type="button"
                      onClick={() => setCtaSize(s)}
                      className={`flex-1 h-8 rounded text-xs font-medium border transition-all ${
                        ctaSize === s ? "border-[#149096] bg-[#149096] text-white" : "border-gray-200 text-gray-600 hover:border-gray-300"
                      }`}>
                      {s === "sm" ? "Small" : s === "md" ? "Medium" : "Large"}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input type="checkbox" id="cta-full-width" checked={ctaFullWidth} onChange={e => setCtaFullWidth(e.target.checked)} className="w-4 h-4 rounded border-gray-300 text-[#149096]" />
                <label htmlFor="cta-full-width" className="text-sm text-gray-700 cursor-pointer">Full width button</label>
              </div>
            </div>

            {/* Preview */}
            <div className="p-3 rounded-lg border border-gray-100 bg-gray-50 flex justify-center">
              <span style={{ display: ctaFullWidth ? "block" : "inline-block", textAlign: "center", width: ctaFullWidth ? "100%" : "auto", padding: ctaSize === "sm" ? "8px 18px" : ctaSize === "lg" ? "16px 36px" : "12px 28px", backgroundColor: ctaBgColor, color: ctaTextColor, borderRadius: "8px", fontWeight: 700, fontSize: ctaSize === "sm" ? "13px" : ctaSize === "lg" ? "18px" : "15px", boxShadow: "0 2px 8px rgba(0,0,0,0.12)", cursor: "default" }}>
                {ctaText || "Click Here"}
              </span>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCtaDialogOpen(false)}>Cancel</Button>
            <Button onClick={insertCtaButton} disabled={!ctaText.trim()} style={{ background: "#149096" }} className="text-white">
              Insert Button
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Link Dialog */}
      <Dialog open={linkDialogOpen} onOpenChange={setLinkDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <LinkIcon className="w-5 h-5 text-[#149096]" /> Insert Link
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1.5">URL</label>
              <Input
                placeholder="https://example.com"
                value={linkUrl}
                onChange={e => setLinkUrl(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") insertLink(); }}
                autoFocus
              />
            </div>
          </div>
          <DialogFooter>
            {editor.isActive("link") && (
              <Button variant="outline" className="text-red-500 hover:text-red-600 mr-auto"
                onClick={() => { editor.chain().focus().extendMarkRange("link").unsetLink().run(); setLinkDialogOpen(false); }}>
                <X className="w-4 h-4 mr-1" /> Remove link
              </Button>
            )}
            <Button variant="outline" onClick={() => setLinkDialogOpen(false)}>Cancel</Button>
            <Button onClick={insertLink} style={{ background: "#149096" }} className="text-white">
              {linkUrl.trim() ? "Insert Link" : "Remove Link"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Read-only display ────────────────────────────────────────────────────────

/**
 * RichTextDisplay — renders saved HTML from RichTextEditor in read-only mode.
 * Use wherever rich text content is displayed (case detail, admin preview, etc.)
 */
export function RichTextDisplay({
  html,
  content,
  className,
}: {
  html?: string;
  content?: string;
  className?: string;
}) {
  const resolvedHtml = html ?? content ?? "";
  const displayRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = displayRef.current;
    if (!root) return;
    // Normalize only this rendered copy, never the saved HTML or editor value.
    const normalizeAttribute = (element: Element, attribute: string) => {
      const authored = element.getAttribute(attribute);
      if (authored === null) return;
      const destination = normalizeAuthoredLink(authored);
      if (destination !== authored) element.setAttribute(attribute, destination);
    };
    root.querySelectorAll("[data-cta-btn]").forEach(button => {
      const action = button.getAttribute("data-action") || "url";
      if (action === "url") normalizeAttribute(button, "data-link");
      if (action === "open_popup") normalizeAttribute(button, "data-popup");
      if (action === "download_file") normalizeAttribute(button, "data-download");
    });
  }, [resolvedHtml]);
  if (!resolvedHtml) return null;
  return (
    <div
      ref={displayRef}
      className={cn(
        "prose prose-sm max-w-none text-gray-700",
        "[&_h1]:text-lg [&_h1]:font-extrabold [&_h1]:text-[#0e1e2e] [&_h1]:mt-4 [&_h1]:mb-2",
        "[&_h2]:text-base [&_h2]:font-bold [&_h2]:text-[#0e1e2e] [&_h2]:mt-3 [&_h2]:mb-1",
        "[&_h3]:text-sm [&_h3]:font-semibold [&_h3]:text-[#0e4a50] [&_h3]:mt-2 [&_h3]:mb-1",
        "[&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-1",
        "[&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-1",
        "[&_li]:my-0.5",
        "[&_blockquote]:border-l-[3px] [&_blockquote]:border-[#149096] [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-gray-500 [&_blockquote]:my-2",
        "[&_hr]:border-t [&_hr]:border-gray-200 [&_hr]:my-2",
        "[&_strong]:font-bold",
        "[&_em]:italic",
        "[&_u]:underline",
        "[&_s]:line-through",
        "[&_a]:text-[#149096] [&_a]:underline",
        "[&_p]:my-1",
        "[&_code]:bg-gray-100 [&_code]:rounded [&_code]:px-1 [&_code]:text-xs [&_code]:font-mono",
        "[&_img]:max-w-full [&_img]:rounded-lg [&_img]:my-2",
        "[&_iframe]:max-w-full [&_iframe]:rounded-lg [&_iframe]:my-2",
        "[&_video]:max-w-full [&_video]:rounded-lg [&_video]:my-2",
        "[&_table]:w-full [&_table]:border-collapse [&_table]:my-3 [&_table]:text-sm",
        "[&_th]:border [&_th]:border-gray-300 [&_th]:bg-[color:color-mix(in_srgb,var(--org-primary)_8%,transparent)] [&_th]:px-3 [&_th]:py-2 [&_th]:font-semibold [&_th]:text-left [&_th]:text-[var(--org-primary)]",
        "[&_td]:border [&_td]:border-gray-300 [&_td]:px-3 [&_td]:py-2 [&_td]:align-top",
        "[&_tr:nth-child(even)_td]:bg-gray-50",
        className,
      )}
      dangerouslySetInnerHTML={{ __html: normalizeAuthoredHtmlLinks(resolvedHtml) }}
    />
  );
}




// ─── Backward-compat aliases ──────────────────────────────────────────────────
/** Alias for RichTextDisplay — used by pages that import { RichTextContent } */
export function RichTextContent({ html, className }: { html: string; className?: string }) {
  return <RichTextDisplay html={html} className={className} />;
}

export default RichTextEditor;
