import { useEffect, useState } from "react";
import { BookOpen, Layers, Video, Library } from "lucide-react";
import FilesPage from "./FilesPage";
import QuizzesPage from "./QuizzesPage";
import FlashcardsPage from "./FlashcardsPage";
import RecordEditPage from "./RecordEditPage";
import { getCourse360MediaLibraryHref } from "@/lib/course360MediaLibrary";
import { useCourse360ToolNavigation } from "@/hooks/useCourse360ToolNavigation";
import { course360IsPublicAppPurchase } from "@shared/course360PublicOffering";

type TabId = "library" | "record-edit" | "quizzes" | "flashcards";

function getDefaultTab(): TabId {
  const hash = window.location.hash.replace("#", "");
  // Legacy hash redirects
  if (hash === "files" || hash === "upload" || hash === "media-files") return "library";
  const validTabs: TabId[] = ["library", "record-edit", "quizzes", "flashcards"];
  return validTabs.includes(hash as TabId) ? (hash as TabId) : "library";
}

const TABS: { id: TabId; label: string; icon: React.ElementType }[] = [
  { id: "library", label: "Content Library", icon: Library },
  { id: "record-edit", label: "Course360™ Studio™", icon: Video },
  { id: "quizzes", label: "Quizzes", icon: BookOpen },
  { id: "flashcards", label: "Flashcards", icon: Layers },
];

export default function MediaLibraryPage() {
  const [activeTab, setActiveTab] = useState<TabId>(getDefaultTab);
  const { hasStudio } = useCourse360ToolNavigation();
  // Derive before effects: a direct/saved hash must never mount Studio while
  // capability is loading, denied, or unavailable, including after revocation.
  const visibleTab = activeTab === "record-edit" && !hasStudio ? "library" : activeTab;
  const libraryHref = getCourse360MediaLibraryHref(visibleTab);
  const needsMainDomain = libraryHref.startsWith("https://");

  useEffect(() => {
    const readHash = () => setActiveTab(getDefaultTab());
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, []);

  useEffect(() => {
    if (!hasStudio && (activeTab === "record-edit" || window.location.hash === "#record-edit")) {
      setActiveTab("library");
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}#library`);
    }
  }, [activeTab, hasStudio]);

  useEffect(() => {
    if (needsMainDomain) window.location.replace(libraryHref);
  }, [libraryHref, needsMainDomain]);

  const handleTabChange = (tab: TabId) => {
    if (tab === "record-edit" && !hasStudio) return;
    setActiveTab(tab);
    window.location.hash = tab;
  };

  if (needsMainDomain) {
    return <p className="p-6 text-sm text-muted-foreground">Opening your main Course360™ account's media library. <a className="text-primary underline" href={libraryHref}>Continue to Media Library</a></p>;
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="px-6 py-3 border-b border-border bg-primary/5 shrink-0">
        <h1 className="text-sm font-semibold">Your organization's Course360™ Media Library</h1>
        <p className="text-xs text-muted-foreground mt-1">{course360IsPublicAppPurchase("studio") && course360IsPublicAppPurchase("creator")
          ? "Included with your main Course360™ account. Studio, Creator, and Quiz Creator can save here; storage follows your organization's Course360™ plan, not a Studio subscription."
          : "Included with your main Course360™ account for your LMS content and Quiz Creator media. Storage follows your organization's Course360™ plan; no separate app subscription is required for this library."}</p>
      </div>
      {/* Tab bar */}
      <div className="flex items-center gap-0 px-6 border-b border-border bg-background shrink-0">
        {TABS.filter(tab => tab.id !== "record-edit" || hasStudio).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => handleTabChange(tab.id)}
              className={`flex items-center gap-1.5 px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                visibleTab === tab.id
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      <div className="flex-1 min-h-0 overflow-auto">
        {visibleTab === "library" && <FilesPage />}
        {visibleTab === "record-edit" && hasStudio && <RecordEditPage />}
        {visibleTab === "quizzes" && <QuizzesPage />}
        {visibleTab === "flashcards" && <FlashcardsPage />}
      </div>
    </div>
  );
}
