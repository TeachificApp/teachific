import { useState, useRef } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, Upload, Image, Film, Music, FileText, X, Check, Tag, Search } from "lucide-react";
import { toast } from "sonner";
import { parseCourse360MediaTags } from "@/lib/course360MediaLibrary";

export type MediaItem = {
  id: number;
  orgId?: number;
  url: string;
  filename: string;
  altText?: string | null;
  mimeType: string;
  tags: string[];
  fileSize: number;
  createdAt: Date;
};

interface MediaLibraryPickerProps {
  orgId: number;
  onSelect: (item: MediaItem) => void;
  accept?: "image" | "audio" | "video" | "all";
  trigger?: React.ReactNode;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function MediaIcon({ mimeType, className }: { mimeType: string; className?: string }) {
  if (mimeType.startsWith("image/")) return <Image className={className} />;
  if (mimeType.startsWith("video/")) return <Film className={className} />;
  if (mimeType.startsWith("audio/")) return <Music className={className} />;
  return <FileText className={className} />;
}

// A school/type switch unmounts every old selection, upload control and dialog.
export function MediaLibraryPicker(props: MediaLibraryPickerProps) {
  return <ScopedMediaLibraryPicker key={`${props.orgId}:${props.accept ?? "all"}`} {...props} />;
}

function ScopedMediaLibraryPicker({ orgId, onSelect, accept = "all", trigger }: MediaLibraryPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "image" | "audio" | "video" | "document">(accept);
  const [tagFilter, setTagFilter] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 30;
  const [selected, setSelected] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [newTagInput, setNewTagInput] = useState<Record<number, string>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: mediaResult, refetch, isLoading, isFetching, error } = trpc.forms.media.list.useQuery(
    { orgId, page, pageSize, mimeType: ["image", "audio", "video"].includes(typeFilter) ? `${typeFilter}/` : undefined, tag: tagFilter || undefined },
    { enabled: open }
  );
  // Retain old array fixtures while honoring the actual paginated server API.
  const rawItems = Array.isArray(mediaResult) ? mediaResult : mediaResult?.items ?? [];
  const mediaItems = rawItems.map((item: any) => ({ ...item, tags: parseCourse360MediaTags(item.tags) })) as MediaItem[];
  const total = Array.isArray(mediaResult) ? mediaResult.length : mediaResult?.total ?? 0;
  const busy = isLoading || isFetching;
  const uploadMutation = trpc.forms.media.upload.useMutation({
    onSuccess: () => { refetch(); setUploading(false); toast.success("File uploaded to media library"); },
    onError: (e) => { setUploading(false); toast.error(e.message); },
  });
  const updateTagsMutation = trpc.forms.media.updateTags.useMutation({
    onSuccess: () => refetch(),
  });
  const deleteMutation = trpc.forms.media.delete.useMutation({
    onSuccess: () => { refetch(); toast.success("File deleted"); },
  });

  const items = (mediaItems as MediaItem[]).filter((item) => {
    const matchesSearch = !search || item.filename.toLowerCase().includes(search.toLowerCase());
    const matchesSchool = item.orgId === undefined || item.orgId === orgId;
    const matchesAccept = accept === "all" || item.mimeType.startsWith(`${accept}/`);
    const matchesType =
      typeFilter === "all" ||
      (typeFilter === "image" && item.mimeType.startsWith("image/")) ||
      (typeFilter === "audio" && item.mimeType.startsWith("audio/")) ||
      (typeFilter === "video" && item.mimeType.startsWith("video/")) ||
      (typeFilter === "document" && !item.mimeType.startsWith("image/") && !item.mimeType.startsWith("video/") && !item.mimeType.startsWith("audio/"));
    const matchesTag = !tagFilter || item.tags?.includes(tagFilter);
    return matchesSchool && matchesAccept && matchesSearch && matchesType && matchesTag;
  });

  const allTags = Array.from(new Set([...mediaItems.flatMap((i) => i.tags ?? []), ...(tagFilter ? [tagFilter] : [])]));

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (accept !== "all" && !file.type.startsWith(`${accept}/`)) {
      toast.error(`Choose an ${accept} file for this attachment.`);
      e.target.value = "";
      return;
    }
    setUploading(true);
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = (reader.result as string).split(",")[1];
      uploadMutation.mutate({
        orgId,
        filename: file.name,
        mimeType: file.type,
        base64,
        fileSize: file.size,
        tags: [],
      } as any);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSelect = () => {
    if (busy || error) return;
    const item = items.find((i) => i.id === selected);
    if (item) {
      onSelect(item);
      setOpen(false);
      setSelected(null);
    }
  };

  const addTag = (itemId: number) => {
    const tag = newTagInput[itemId]?.trim();
    if (!tag) return;
    const item = (mediaItems as MediaItem[]).find((i) => i.id === itemId);
    if (!item) return;
    const newTags = [...(item.tags ?? []), tag];
    updateTagsMutation.mutate({ id: itemId, orgId, tags: newTags });
    setNewTagInput((prev) => ({ ...prev, [itemId]: "" }));
  };

  const removeTag = (itemId: number, tag: string) => {
    const item = (mediaItems as MediaItem[]).find((i) => i.id === itemId);
    if (!item) return;
    updateTagsMutation.mutate({ id: itemId, orgId, tags: (item.tags ?? []).filter((t) => t !== tag) });
  };

  const acceptAttr =
    accept !== "all" ? `${accept}/*` : "image/*,audio/*,video/*,application/pdf,.doc,.docx";

  return (
    <Dialog open={open} onOpenChange={(value) => { setOpen(value); setSelected(null); }}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="outline" size="sm" className="gap-1.5">
            <Image className="h-3.5 w-3.5" />
            Media Library
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-4xl h-[80vh] flex flex-col p-0">
        <DialogHeader className="px-6 pt-6 pb-0 shrink-0">
          <DialogTitle>Media Library</DialogTitle>
          <DialogDescription>Browse and insert files from your selected school's main-account library.</DialogDescription>
        </DialogHeader>

        {/* Toolbar */}
        <div className="px-6 py-3 border-b border-border flex items-center gap-3 flex-wrap shrink-0">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search files on this page..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setSelected(null); }}
              className="pl-8 h-8 text-sm"
            />
          </div>
          {accept === "all" && <Select value={typeFilter} onValueChange={(v: any) => { setTypeFilter(v); setPage(1); setSelected(null); }}>
            <SelectTrigger className="h-8 text-xs w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              <SelectItem value="image">Images</SelectItem>
              <SelectItem value="audio">Audio</SelectItem>
              <SelectItem value="video">Videos</SelectItem>
              <SelectItem value="document">Documents</SelectItem>
            </SelectContent>
          </Select>}
          {allTags.length > 0 && (
            <Select value={tagFilter || "all"} onValueChange={(v) => { setTagFilter(v === "all" ? "" : v); setPage(1); setSelected(null); }}>
              <SelectTrigger className="h-8 text-xs w-36">
                <SelectValue placeholder="All tags" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All tags</SelectItem>
                {allTags.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 h-8 text-xs"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
          >
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            Upload
          </Button>
          <input ref={fileInputRef} type="file" accept={acceptAttr} className="hidden" onChange={handleFileUpload} />
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-auto px-6 py-4">
          <p className="mb-3 text-xs text-muted-foreground">School #{orgId} · Filename search and document filtering apply to this page. Browse older files with Next page. Tags shown are from this page; selected tag filters apply across pages.</p>
          {error ? <div role="alert" className="text-sm text-destructive">{error.message}<Button variant="outline" size="sm" onClick={() => refetch()}>Retry</Button></div>
          : busy ? <p role="status" className="text-sm text-muted-foreground">Loading library files…</p>
          : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-muted-foreground">
              <Image className="h-12 w-12 opacity-30" />
              <p className="text-sm">No matching files on this page. Try another page, change filters, or upload a file above.</p>
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
              {items.map((item) => {
                const isSelected = selected === item.id;
                return (
                  <div
                    key={item.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`Select ${item.filename}`}
                    aria-pressed={isSelected}
                    className={`group relative border rounded-lg overflow-hidden cursor-pointer transition-all ${
                      isSelected ? "border-primary ring-2 ring-primary/30" : "border-border hover:border-primary/50"
                    }`}
                    onClick={() => setSelected(isSelected ? null : item.id)}
                    onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setSelected(isSelected ? null : item.id); } }}
                  >
                    {/* Thumbnail */}
                    <div className="aspect-square bg-muted flex items-center justify-center overflow-hidden">
                      {item.mimeType.startsWith("image/") ? (
                        <img src={item.url} alt={item.filename} className="w-full h-full object-cover" />
                      ) : (
                        <MediaIcon mimeType={item.mimeType} className="h-8 w-8 text-muted-foreground" />
                      )}
                    </div>

                    {/* Selected check */}
                    {isSelected && (
                      <div className="absolute top-1 right-1 bg-primary text-primary-foreground rounded-full p-0.5">
                        <Check className="h-3 w-3" />
                      </div>
                    )}

                    {/* Delete button */}
                    <button
                      className="absolute top-1 left-1 bg-background/80 rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                      aria-label={`Delete ${item.filename}`}
                      onClick={(e) => { e.stopPropagation(); setSelected(null); deleteMutation.mutate({ id: item.id, orgId }); }}
                    >
                      <X className="h-3 w-3 text-destructive" />
                    </button>

                    {/* Info */}
                    <div className="p-2">
                      <p className="text-xs font-medium truncate">{item.filename}</p>
                      <p className="text-xs text-muted-foreground">{formatBytes(item.fileSize ?? 0)}</p>

                      {/* Tags */}
                      <div className="flex flex-wrap gap-0.5 mt-1">
                        {(item.tags ?? []).map((tag) => (
                          <Badge
                            key={tag}
                            variant="secondary"
                            className="text-[10px] px-1 py-0 gap-0.5 cursor-pointer"
                            onClick={(e) => { e.stopPropagation(); removeTag(item.id, tag); }}
                          >
                            {tag} <X className="h-2 w-2" />
                          </Badge>
                        ))}
                      </div>

                      {/* Add tag */}
                      <div
                        className="flex gap-1 mt-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Input
                          placeholder="+ tag"
                          value={newTagInput[item.id] ?? ""}
                          onChange={(e) => setNewTagInput((prev) => ({ ...prev, [item.id]: e.target.value }))}
                          onKeyDown={(e) => { if (e.key === "Enter") addTag(item.id); }}
                          className="h-5 text-[10px] px-1.5"
                        />
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-5 w-5 p-0"
                          onClick={() => addTag(item.id)}
                        >
                          <Tag className="h-2.5 w-2.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-border flex items-center justify-between shrink-0">
          <span className="text-sm text-muted-foreground">{items.length} shown · {total} matching type/tag · Page {page} of {Math.max(1, Math.ceil(total / pageSize))}</span>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={page <= 1 || busy} onClick={() => { setPage(p => p - 1); setSelected(null); }}>Previous page</Button>
            <Button variant="outline" disabled={page * pageSize >= total || busy || !!error} onClick={() => { setPage(p => p + 1); setSelected(null); }}>Next page</Button>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={handleSelect} disabled={!items.some(i => i.id === selected) || busy || !!error}>
              Insert Selected
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
