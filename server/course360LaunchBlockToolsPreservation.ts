import { createHash } from "node:crypto";

/** Exact newest-to-f85 reconstruction. No old helper imports, path aliases,
 * fuzzy matching, mutable records, filesystem reads, or caller-dependent rules. */
type ExactEdit = { readonly start: number; readonly end: number; readonly before: string; readonly after: string };
type ExactInverse = { readonly path: string; readonly baselineSha256: string; readonly approvedSha256: string; readonly edits: readonly ExactEdit[] };
type NewPin = { readonly path: string; readonly approvedSha256: string };
type HistoricalPin = { readonly path: string; readonly sha256: string; readonly pinnedBy: string; readonly pinExport: string; readonly pinField: string };
function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}
export const COURSE360_BLOCK_TOOLS_INVERSES: readonly ExactInverse[] = deepFreeze([
  {
    "path": "client/src/components/AssignmentBlockEditor.tsx",
    "baselineSha256": "8a938a7a7654df9ab2c450244590c7d2fab646699910cc6be1a715d039319768",
    "approvedSha256": "d06e3ceb38fa26df84b272088ad70c74498b5ee0784e2757779fe636328d52c8",
    "edits": [
      {
        "start": 12,
        "end": 13,
        "before": "",
        "after": "import { Course360BlockVisibilityEditor, Course360BlockVisibilityEditorContext } from \"@/components/Course360BlockVisibility\";\n"
      },
      {
        "start": 29,
        "end": 31,
        "before": "",
        "after": "  const visibilityEditorId = React.useContext(Course360BlockVisibilityEditorContext);\n  if (visibilityEditorId !== block.id) return <Course360BlockVisibilityEditor blockId={block.id} data={block.data ?? {}} onChange={onUpdate}><BlockSettings block={block} onUpdate={onUpdate} /></Course360BlockVisibilityEditor>;\n"
      }
    ]
  },
  {
    "path": "client/src/components/BlockPreview.tsx",
    "baselineSha256": "4422dee33dd04f11bf90da5b03a540a856837ebebb0cb1a37736448c143aad9f",
    "approvedSha256": "b561726396877dc03fdb3db4ee6451bfe39f9c4c096b30650583398c1718b742",
    "edits": [
      {
        "start": 19,
        "end": 21,
        "before": "",
        "after": "import { Course360BlockVisibilityRender, Course360BlockVisibilityRenderContext } from \"@/components/Course360BlockVisibilityIntegration\";\nimport { Course360LandingReviewSamples } from \"@/components/Course360LandingReviewSamples\";\n"
      },
      {
        "start": 119,
        "end": 121,
        "before": "",
        "after": "  const visibilityRenderBlock = React.useContext(Course360BlockVisibilityRenderContext);\n  if (visibilityRenderBlock !== block) return <Course360BlockVisibilityRender block={block}><BlockPreview block={block} coursePrice={coursePrice} courseTitle={courseTitle} courseId={courseId} onEnroll={onEnroll} onCheckoutPage={onCheckoutPage} /></Course360BlockVisibilityRender>;\n"
      },
      {
        "start": 474,
        "end": 475,
        "before": "",
        "after": "            <Course360LandingReviewSamples data={d} />\n"
      }
    ]
  },
  {
    "path": "client/src/components/EmailBlockEditor.tsx",
    "baselineSha256": "7306708b7af831f8c43e9ad286582724c6514f5b5de4dcd40785fcfae2bce231",
    "approvedSha256": "db98cd8d2118487abde4af85a0e8c12795688c2518e9840e419008cfa35c5e7c",
    "edits": [
      {
        "start": 9,
        "end": 10,
        "before": "",
        "after": "import { Course360BlockVisibilityEditorContext } from \"@/components/Course360BlockVisibility\";\n"
      },
      {
        "start": 1505,
        "end": 1506,
        "before": "",
        "after": "                <Course360BlockVisibilityEditorContext.Provider value={selectedBlock.id}>\n"
      },
      {
        "start": 1510,
        "end": 1511,
        "before": "",
        "after": "                </Course360BlockVisibilityEditorContext.Provider>\n"
      }
    ]
  },
  {
    "path": "client/src/components/PageBuilder.tsx",
    "baselineSha256": "b56eee10d37cf353a465765727caf857681345786e597f8016f0b875ec9e1b45",
    "approvedSha256": "8cc1bea2f1571f89f5d2f47d682eac0e510ceb8637e7ee45dffda9986323e889",
    "edits": [
      {
        "start": 2,
        "end": 3,
        "before": "",
        "after": "import { Course360BlockVisibilityEditor, Course360BlockVisibilityEditorContext } from \"@/components/Course360BlockVisibility\";\n"
      },
      {
        "start": 1046,
        "end": 1048,
        "before": "",
        "after": "  const visibilityEditorId = React.useContext(Course360BlockVisibilityEditorContext);\n  if (visibilityEditorId !== block.id) return <Course360BlockVisibilityEditor blockId={block.id} data={block.data ?? {}} onChange={onChange}><BlockSettings block={block} onChange={onChange} courses={courses} orgId={orgId} /></Course360BlockVisibilityEditor>;\n"
      }
    ]
  },
  {
    "path": "client/src/components/WysiwygPageBuilder.tsx",
    "baselineSha256": "e14d7cb3f347b8f4ac5d9c0b219bbc8e638b26f7d56f9fb7cd277c1d1045251d",
    "approvedSha256": "7cbbbe3183f1453ad7df1067f1cdaaa79a35fcf9ee72e4b4dc6ef37fc3601f16",
    "edits": [
      {
        "start": 83,
        "end": 84,
        "before": "",
        "after": "import { Course360BlockVisibilitySettings } from \"@/components/Course360BlockVisibility\";\n"
      },
      {
        "start": 1036,
        "end": 1037,
        "before": "",
        "after": "          <Course360BlockVisibilitySettings data={d} onChange={onChange} />\n"
      }
    ]
  },
  {
    "path": "client/src/pages/AssignmentDetail.tsx",
    "baselineSha256": "f0b520eeae98140db7cc7a91f525a32e19c700d0f5e72b9f66ceb6b044ee6a6e",
    "approvedSha256": "53139c6e5d9024ce0a88a7888d1f20d9e9b46b78f9140d18f11ddd5cfe137f4f",
    "edits": [
      {
        "start": 16,
        "end": 17,
        "before": "",
        "after": "import { Course360PublishedBlockBoundary } from \"@/components/Course360BlockVisibility\";\n"
      },
      {
        "start": 196,
        "end": 197,
        "before": "",
        "after": "              <Course360PublishedBlockBoundary key={block.id} data={block.data ?? {}}>\n"
      },
      {
        "start": 198,
        "end": 199,
        "before": "",
        "after": "              </Course360PublishedBlockBoundary>\n"
      }
    ]
  },
  {
    "path": "client/src/pages/DigitalProductSalesPage.tsx",
    "baselineSha256": "e074b3996d770d75437671d2b6012ba6b00b3b816a294d87632983c5c056b744",
    "approvedSha256": "9a117945ec27f3b2e1cd659175c3c109ec2081d61eb7b584286645942b09f740",
    "edits": [
      {
        "start": 19,
        "end": 22,
        "before": "",
        "after": "import { Course360PublishedBlockBoundary } from \"@/components/Course360BlockVisibility\";\nimport { Course360PublishedBlockContent } from \"@/components/Course360PublishedVisibilityAdapters\";\n\n"
      },
      {
        "start": 24,
        "end": 25,
        "before": "",
        "after": "  return <Course360PublishedBlockBoundary key={block.id ?? idx} data={block.data ?? {}}><Course360PublishedBlockContent render={() => {\n"
      },
      {
        "start": 208,
        "end": 209,
        "before": "",
        "after": "  }} /></Course360PublishedBlockBoundary>;\n"
      }
    ]
  },
  {
    "path": "client/src/pages/PublicFunnelPage.tsx",
    "baselineSha256": "5164e4410e7b1ed1e8f4d58a8766de9d3d52494efb60e0259018405ba8eecc5d",
    "approvedSha256": "3efb6c4d9cc76abfa40b50d013f88eba662b051c380ee33d55c96b849afa5349",
    "edits": [
      {
        "start": 5,
        "end": 8,
        "before": "",
        "after": "import { course360PublishedRenderer } from \"@/components/Course360PublishedVisibilityAdapters\";\nconst course360PublishedOriginalFunnelRenderer = renderBlockPreview;\n\n"
      },
      {
        "start": 9,
        "end": 10,
        "before": "",
        "after": "  const renderBlockPreview = course360PublishedRenderer<Block>(course360PublishedOriginalFunnelRenderer);\n"
      }
    ]
  },
  {
    "path": "client/src/pages/PublicPagePage.tsx",
    "baselineSha256": "242049dcebb46f464e315f8fc637339cccc0c8d88fb086b9e1fe66a545eead90",
    "approvedSha256": "19fd24823fd0eb9c2d4ee22cd9c0fe5f5c409fbdef5dd2ac5425d4cdb6e46250",
    "edits": [
      {
        "start": 8,
        "end": 11,
        "before": "",
        "after": "import { course360PublishedRenderer } from \"@/components/Course360PublishedVisibilityAdapters\";\nconst course360PublishedOriginalPageRenderer = renderBlockPreview;\n\n"
      },
      {
        "start": 12,
        "end": 13,
        "before": "",
        "after": "  const renderBlockPreview = course360PublishedRenderer<Block>(course360PublishedOriginalPageRenderer);\n"
      }
    ]
  },
  {
    "path": "client/src/pages/WebinarRegisterPage.tsx",
    "baselineSha256": "24e4a2ccc2c5f4e5a9337b25440d7cf9f3fa2da1b3daaae96870c7fb1e8e0207",
    "approvedSha256": "db604a77ee30638f1956c00497b6e88f6a8c1a67f9fa2f8c741e2c9ceb1914b5",
    "edits": [
      {
        "start": 9,
        "end": 12,
        "before": "",
        "after": "\nimport { Course360PublishedBlockBoundary } from \"@/components/Course360BlockVisibility\";\nimport { Course360PublishedBlockContent } from \"@/components/Course360PublishedVisibilityAdapters\";\n"
      },
      {
        "start": 68,
        "end": 69,
        "before": "",
        "after": "  return <Course360PublishedBlockBoundary key={block.id} data={block.data ?? {}}><Course360PublishedBlockContent render={() => {\n"
      },
      {
        "start": 196,
        "end": 197,
        "before": "",
        "after": "  }} /></Course360PublishedBlockBoundary>;\n"
      }
    ]
  },
  {
    "path": "client/src/pages/admin/LandingPageBuilder.tsx",
    "baselineSha256": "ab1bab223d837ef7986ddebe320835b918c9fdba515da6e09c6b0f606b6cd092",
    "approvedSha256": "e3fcfaddd394241299736865f54451f6c21f2d4e93f0ddc51177652f765426c4",
    "edits": [
      {
        "start": 38,
        "end": 39,
        "before": "",
        "after": "import { Course360LandingBlockAi } from \"@/components/Course360LandingBlockAi\";\n"
      },
      {
        "start": 52,
        "end": 53,
        "before": "",
        "after": "import { Course360BlockVisibilityEditor, Course360BlockVisibilityEditorContext } from \"@/components/Course360BlockVisibility\";\n"
      },
      {
        "start": 2563,
        "end": 2565,
        "before": "",
        "after": "  const visibilityEditorId = React.useContext(Course360BlockVisibilityEditorContext);\n  if (visibilityEditorId !== block.id) return <Course360BlockVisibilityEditor blockId={block.id} data={block.data ?? {}} onChange={onChange}><BlockSettings block={block} onChange={onChange} lessonId={lessonId} courseId={courseId} /></Course360BlockVisibilityEditor>;\n"
      },
      {
        "start": 6106,
        "end": 6111,
        "before": "",
        "after": "                <Course360LandingBlockAi\n                  key={`${orgId}:${numericCourseId}:${selectedBlock.id}`}\n                  courseId={numericCourseId} orgId={orgId} block={selectedBlock} pageBlocks={blocks}\n                  onApply={(data) => updateBlock(selectedBlock.id, data)}\n                />\n"
      }
    ]
  },
  {
    "path": "client/src/pages/lms/CourseLanding.tsx",
    "baselineSha256": "fb2d0911c180996627d9b18b09f0985e07606d4c02159858e6dbf04f332d9573",
    "approvedSha256": "c84e103c3144bcb28327940fd98eea1cbf6aa59a23dffba63827aa9941b2e805",
    "edits": [
      {
        "start": 31,
        "end": 35,
        "before": "",
        "after": "import { useContext } from \"react\";\nimport { Course360PublishedBlockBoundary } from \"@/components/Course360BlockVisibility\";\nimport { Course360PublishedBlockInstance, Course360PublishedBlockInstanceContext } from \"@/components/Course360PublishedVisibilityAdapters\";\nimport { Course360LandingReviewSamples } from \"@/components/Course360LandingReviewSamples\";\n"
      },
      {
        "start": 225,
        "end": 229,
        "before": "",
        "after": "  const publishedInstance = useContext(Course360PublishedBlockInstanceContext);\n  if (publishedInstance !== block) {\n    return <Course360PublishedBlockInstance block={block}><RenderBlock block={block} course={course} onEnroll={onEnroll} onEnrollWithOption={onEnrollWithOption} enrolling={enrolling} ctaText={ctaText} price={price} selectedPricingOptionId={selectedPricingOptionId} onSelectPricingOption={onSelectPricingOption} slug={slug} enrollment={enrollment} user={user} onFreePreviewClick={onFreePreviewClick} isDraft={isDraft} onDraftNotify={onDraftNotify} /></Course360PublishedBlockInstance>;\n  }\n"
      },
      {
        "start": 527,
        "end": 528,
        "before": "",
        "after": "            <Course360LandingReviewSamples data={d} />\n"
      },
      {
        "start": 1500,
        "end": 1501,
        "before": "",
        "after": "            <Course360PublishedBlockBoundary key={block.id} data={block.data ?? {}}>\n"
      },
      {
        "start": 1510,
        "end": 1511,
        "before": "",
        "after": "            </Course360PublishedBlockBoundary>\n"
      }
    ]
  },
  {
    "path": "client/src/pages/lms/CourseOverview.tsx",
    "baselineSha256": "4a2ea17be0283341a93a78691f32b7059de220f9601cc6b037d31721fbcfdf11",
    "approvedSha256": "1e6341a9e09d3e87cf9b3fc7259d934cb5c1200d84cc999dd5927fcd0c86e237",
    "edits": [
      {
        "start": 30,
        "end": 31,
        "before": "",
        "after": "import { Course360PublishedBlockBoundary } from \"@/components/Course360BlockVisibility\";\n"
      },
      {
        "start": 450,
        "end": 451,
        "before": "",
        "after": "              <Course360PublishedBlockBoundary key={block.id} data={block.data ?? {}}>\n"
      },
      {
        "start": 452,
        "end": 453,
        "before": "",
        "after": "              </Course360PublishedBlockBoundary>\n"
      },
      {
        "start": 478,
        "end": 479,
        "before": "",
        "after": "              <Course360PublishedBlockBoundary key={block.id} data={block.data ?? {}}>\n"
      },
      {
        "start": 480,
        "end": 481,
        "before": "",
        "after": "              </Course360PublishedBlockBoundary>\n"
      },
      {
        "start": 570,
        "end": 571,
        "before": "",
        "after": "              <Course360PublishedBlockBoundary key={block.id} data={block.data ?? {}}>\n"
      },
      {
        "start": 572,
        "end": 573,
        "before": "",
        "after": "              </Course360PublishedBlockBoundary>\n"
      }
    ]
  },
  {
    "path": "client/src/pages/lms/CoursePlayer.tsx",
    "baselineSha256": "be317714fccf12f49a7f777e538dece15544c03f8cd3d736a94ea4e66ed8109c",
    "approvedSha256": "0c4ebcb6e38a1d4553d3b9e70626985141423c3f0fcfe35ab0876a5c27d59329",
    "edits": [
      {
        "start": 33,
        "end": 34,
        "before": "",
        "after": "import { Course360PublishedBlockBoundary } from \"@/components/Course360BlockVisibility\";\n"
      },
      {
        "start": 2364,
        "end": 2365,
        "before": "",
        "after": "                        <Course360PublishedBlockBoundary key={block.id} data={block.data ?? {}}>{\n"
      },
      {
        "start": 2406,
        "end": 2407,
        "before": "",
        "after": "                        }</Course360PublishedBlockBoundary>\n"
      }
    ]
  },
  {
    "path": "client/src/pages/lms/CourseSalesPage.tsx",
    "baselineSha256": "ecba532b3293e9f31a837fd707e00db405be7c2244c160a89b2b18ad7a037c69",
    "approvedSha256": "abcf167e59183e7ac4fa894adc56d4e8e48f1daf90ed0f7c84cc0050c9aa1659",
    "edits": [
      {
        "start": 3,
        "end": 4,
        "before": "",
        "after": "import { Course360PublishedBlockBoundary } from \"@/components/Course360BlockVisibility\";\n"
      },
      {
        "start": 570,
        "end": 571,
        "before": "",
        "after": "            <Course360PublishedBlockBoundary key={block.id} data={block.data ?? {}}>\n"
      },
      {
        "start": 582,
        "end": 583,
        "before": "",
        "after": "            </Course360PublishedBlockBoundary>\n"
      }
    ]
  },
  {
    "path": "client/src/pages/lms/LandingPageBuilder.tsx",
    "baselineSha256": "8c80dbf2bea99dcadc7ff6519b91384b76b7adfe78e1b21de9aba061163ba639",
    "approvedSha256": "7187d765b424b59dcc933f6185d81c4cac4b666f4e2d0b7a30e60fd6f7c16986",
    "edits": [
      {
        "start": 35,
        "end": 36,
        "before": "",
        "after": "import { Course360LandingBlockAi } from \"@/components/Course360LandingBlockAi\";\n"
      },
      {
        "start": 52,
        "end": 53,
        "before": "",
        "after": "import { Course360BlockVisibilityEditor, Course360BlockVisibilityEditorContext } from \"@/components/Course360BlockVisibility\";\n"
      },
      {
        "start": 2424,
        "end": 2426,
        "before": "",
        "after": "  const visibilityEditorId = React.useContext(Course360BlockVisibilityEditorContext);\n  if (visibilityEditorId !== block.id) return <Course360BlockVisibilityEditor blockId={block.id} data={block.data ?? {}} onChange={onChange}><BlockSettings block={block} onChange={onChange} lessonId={lessonId} courseId={courseId} /></Course360BlockVisibilityEditor>;\n"
      },
      {
        "start": 6149,
        "end": 6154,
        "before": "",
        "after": "                <Course360LandingBlockAi\n                  key={`${orgId}:${numericCourseId}:${selectedBlock.id}`}\n                  courseId={numericCourseId} orgId={orgId} block={selectedBlock} pageBlocks={blocks}\n                  onApply={(data) => { pushUndo(blocks); updateBlock(selectedBlock.id, data); }}\n                />\n"
      }
    ]
  },
  {
    "path": "client/src/pages/lms/OrgLandingPage.tsx",
    "baselineSha256": "b6853517223cc591f339a9312a77ba9c561fe5634d1e5b6693406aa16f921766",
    "approvedSha256": "b578a8250545c62db069166e1e23b307a60ad7137d4d50635dfb884d27bfb21e",
    "edits": [
      {
        "start": 26,
        "end": 29,
        "before": "",
        "after": "import { course360PublishedRenderer } from \"@/components/Course360PublishedVisibilityAdapters\";\nconst course360PublishedOriginalOrgRenderer = renderBlockPreview;\n\n"
      },
      {
        "start": 133,
        "end": 134,
        "before": "",
        "after": "  const renderBlockPreview = course360PublishedRenderer(course360PublishedOriginalOrgRenderer);\n"
      }
    ]
  },
  {
    "path": "client/src/pages/lms/PublicPhysicalProductSalesPage.tsx",
    "baselineSha256": "84f909d507d3c7635ff19697ac568d3802f2e7561a8be9c1336b820a6c0fadf1",
    "approvedSha256": "d05f75d8b7795d2ddd912681dc23005f4ceb5d50947e4292a1ea40eaf922febd",
    "edits": [
      {
        "start": 6,
        "end": 8,
        "before": "",
        "after": "import { Course360PublishedBlockBoundary } from \"@/components/Course360BlockVisibility\";\nimport { Course360PublishedBlockContent } from \"@/components/Course360PublishedVisibilityAdapters\";\n"
      },
      {
        "start": 121,
        "end": 122,
        "before": "",
        "after": "    return <Course360PublishedBlockBoundary key={block.id} data={block.data ?? {}}><Course360PublishedBlockContent render={() => {\n"
      },
      {
        "start": 166,
        "end": 167,
        "before": "",
        "after": "    }} /></Course360PublishedBlockBoundary>;\n"
      }
    ]
  },
  {
    "path": "server/course360CrossToolMobileEditor.test.tsx",
    "baselineSha256": "7d7b5cf7412189c0d5028bcd250d420306b60ab245269983ade80f11ee42cf95",
    "approvedSha256": "df47591252da03d032615cbe675e83215f7be6ade0fac836276ad38ebe73cc46",
    "edits": [
      {
        "start": 24,
        "end": 25,
        "before": "",
        "after": "      aiReformatLandingBlock: mutation(),\n"
      }
    ]
  },
  {
    "path": "server/course360CrossToolMobileSync.test.tsx",
    "baselineSha256": "4c245d024b2e45e2d9fc817ac16ef8d92ba8c02020280e4e65e16a0bf2ae2b73",
    "approvedSha256": "729cd33c550428e0cf576fc04a57eb7a86822baa4780010c52c4194b960b4fe9",
    "edits": [
      {
        "start": 46,
        "end": 47,
        "before": "",
        "after": "    \"lmsAdmin.aiReformatLandingBlock\",\n"
      }
    ]
  },
  {
    "path": "server/course360CrossToolMobileSyncPreservation.test.tsx",
    "baselineSha256": "5ed7a1ceb32d3d50f70f3f320264c715f7e6c79737e6a41c05e4d9c89375bbf0",
    "approvedSha256": "1893d7c792e931dec85e2f7d3180ecd4177d449deb3fd9eb015496ef577836f1",
    "edits": [
      {
        "start": 0,
        "end": 2,
        "before": "",
        "after": "import { restoreCourse360BlockToolsSource } from \"./course360LaunchBlockToolsPreservation\";\nconst readCourse360BlockToolsHistoricalSource = (path: string) => restoreCourse360BlockToolsSource(path, readFileSync(path, \"utf8\"));\n"
      },
      {
        "start": 52,
        "end": 53,
        "before": "      const current = read(file.path);\n",
        "after": "      const current = readCourse360BlockToolsHistoricalSource(file.path);\n"
      },
      {
        "start": 66,
        "end": 67,
        "before": "      const current = read(file.path), pair = file.pairs[0];\n",
        "after": "      const current = readCourse360BlockToolsHistoricalSource(file.path), pair = file.pairs[0];\n"
      },
      {
        "start": 74,
        "end": 75,
        "before": "      const current = read(file.path), original = restoreCourse360MobileSyncSource(file.path, current);\n",
        "after": "      const current = readCourse360BlockToolsHistoricalSource(file.path), original = restoreCourse360MobileSyncSource(file.path, current);\n"
      }
    ]
  },
  {
    "path": "server/course360LandingRendering.test.ts",
    "baselineSha256": "fbac2ffd1d7bbaf8aba45688c88b63e0eff92d6d75509ea60cc9b40bd2507689",
    "approvedSha256": "26a4a8024a031bc106ec67327f9a8f4849b41eb1f8451d5a15fd5bf1b5e2e57c",
    "edits": [
      {
        "start": 2,
        "end": 6,
        "before": "",
        "after": "import { Course360LandingReviewSamples } from \"../client/src/components/Course360LandingReviewSamples\";\nimport { Course360BlockVisibilityEditor, Course360BlockVisibilityEditorContext, Course360PublishedBlockBoundary } from \"../client/src/components/Course360BlockVisibility\";\nimport { Course360PublishedBlockInstance, Course360PublishedBlockInstanceContext } from \"../client/src/components/Course360PublishedVisibilityAdapters\";\nimport { course360PublishedRenderer } from \"../client/src/components/Course360PublishedVisibilityAdapters\";\n"
      },
      {
        "start": 63,
        "end": 65,
        "before": "",
        "after": "  Course360LandingReviewSamples,\n  useContext: React.useContext, Course360BlockVisibilityEditor, Course360BlockVisibilityEditorContext, Course360PublishedBlockBoundary, Course360PublishedBlockInstance, Course360PublishedBlockInstanceContext,\n"
      },
      {
        "start": 94,
        "end": 95,
        "before": "",
        "after": "const publicPageFixtureRenderer = (block: any) => createElement(\"p\", null, block.data?.text ?? \"Saved content\");\n"
      },
      {
        "start": 98,
        "end": 99,
        "before": "  renderBlockPreview: (block: any) => createElement(\"p\", null, block.data?.text ?? \"Saved content\"),\n",
        "after": "  renderBlockPreview: publicPageFixtureRenderer, course360PublishedOriginalPageRenderer: publicPageFixtureRenderer, course360PublishedRenderer,\n"
      }
    ]
  },
  {
    "path": "server/course360LaunchContinuationIntegrationPreservation.test.ts",
    "baselineSha256": "c5eb03092a4d995a2ebbf5bdff919324d9f8c28d417ab4604e749b161a9ecc31",
    "approvedSha256": "4a3cabc5132de82c331e413d5793f3c2d746ff70385a038837507dbfbadf4ccd",
    "edits": [
      {
        "start": 0,
        "end": 2,
        "before": "",
        "after": "import { restoreCourse360BlockToolsSource } from \"./course360LaunchBlockToolsPreservation\";\nconst readCourse360BlockToolsHistoricalSource = (path: string) => restoreCourse360BlockToolsSource(path, readFileSync(path, \"utf8\"));\n"
      },
      {
        "start": 10,
        "end": 12,
        "before": " it.each(COURSE360_CONTINUATION_INVERSES)(\"$path reconstructs exact pinned be560 source with no arbitrary normalization\",row=>{const source=readFileSync(row.path,\"utf8\");expect(hash(source)).toBe(row.approvedSha256);expect(restoreCourse360LaunchContinuationSource(row.path,source)).toBe(readFileSync(`${archive}/baseline/${row.path}`,\"utf8\"));expect(row.baselineSha256).toBe(inventory[row.path]);});\n it.each(COURSE360_CONTINUATION_INVERSES)(\"$path rejects appended, removed and partially inverted approved bytes\",row=>{const source=readFileSync(row.path,\"utf8\");expect(()=>restoreCourse360LaunchContinuationSource(row.path,source+\"\\n\")).toThrow();expect(()=>restoreCourse360LaunchContinuationSource(row.path,source.slice(1))).toThrow();const edit=row.edits.find(item=>item.after.length>0);if(edit)expect(()=>restoreCourse360LaunchContinuationSource(row.path,source.replace(edit.after,edit.before+\"/*unapproved-partial*/\"))).toThrow();});\n",
        "after": " it.each(COURSE360_CONTINUATION_INVERSES)(\"$path reconstructs exact pinned be560 source with no arbitrary normalization\",row=>{const source=readCourse360BlockToolsHistoricalSource(row.path);expect(hash(source)).toBe(row.approvedSha256);expect(restoreCourse360LaunchContinuationSource(row.path,source)).toBe(readFileSync(`${archive}/baseline/${row.path}`,\"utf8\"));expect(row.baselineSha256).toBe(inventory[row.path]);});\n it.each(COURSE360_CONTINUATION_INVERSES)(\"$path rejects appended, removed and partially inverted approved bytes\",row=>{const source=readCourse360BlockToolsHistoricalSource(row.path);expect(()=>restoreCourse360LaunchContinuationSource(row.path,source+\"\\n\")).toThrow();expect(()=>restoreCourse360LaunchContinuationSource(row.path,source.slice(1))).toThrow();const edit=row.edits.find(item=>item.after.length>0);if(edit)expect(()=>restoreCourse360LaunchContinuationSource(row.path,source.replace(edit.after,edit.before+\"/*unapproved-partial*/\"))).toThrow();});\n"
      }
    ]
  },
  {
    "path": "server/course360LaunchContinuationReviewFixPreservation.test.ts",
    "baselineSha256": "a6feb44d42d9019d0e4090993cacd40fce9ffe48cf647aab36b216bbc6a412a7",
    "approvedSha256": "6042d6ed74666d94de2dabc4485c8cd2fc97f644f8db166e7d0d3701caf23c8e",
    "edits": [
      {
        "start": 0,
        "end": 2,
        "before": "",
        "after": "import { restoreCourse360BlockToolsSource } from \"./course360LaunchBlockToolsPreservation\";\nconst readCourse360BlockToolsHistoricalSource = (path: string) => restoreCourse360BlockToolsSource(path, readFileSync(path, \"utf8\"));\n"
      },
      {
        "start": 52,
        "end": 53,
        "before": "    for (const path of tests) expect(hash(readFileSync(path)), path).toBe(inventory[path]);\n",
        "after": "    for (const path of tests) expect(hash(readCourse360BlockToolsHistoricalSource(path)), path).toBe(inventory[path]);\n"
      }
    ]
  },
  {
    "path": "server/course360LaunchForms360Preservation.test.ts",
    "baselineSha256": "48a4ed7393dd94e58d2c43ec01080dfa1300dc5e277ead4503a12f0333ffab39",
    "approvedSha256": "0b4aac97bf07cfbd40a5ce588a6d1da78f4eca6e188afefe9c37a2c0a3979759",
    "edits": [
      {
        "start": 0,
        "end": 8,
        "before": "",
        "after": "import { restoreCourse360BlockToolsSource } from \"./course360LaunchBlockToolsPreservation\";\nconst readCourse360BlockToolsHistoricalSource = (path: string) => restoreCourse360BlockToolsSource(path, readFileSync(path, \"utf8\"));\n// Preserve raw binary inventory bytes; only changed, strictly owned text is reconstructed.\nconst readCourse360BlockToolsHistoricalBytes = (path: string) => {\n  const bytes = readFileSync(path), source = bytes.toString(\"utf8\");\n  const historical = restoreCourse360BlockToolsSource(path, source);\n  return historical === source ? bytes : Buffer.from(historical, \"utf8\");\n};\n"
      },
      {
        "start": 62,
        "end": 63,
        "before": "      const current = readFileSync(path), inverse = COURSE360_FORMS360_NAV_INVERSES.find(row => row.path === path);\n",
        "after": "      const current = readCourse360BlockToolsHistoricalBytes(path), inverse = COURSE360_FORMS360_NAV_INVERSES.find(row => row.path === path);\n"
      },
      {
        "start": 69,
        "end": 70,
        "before": "    for (const path of tests) expect(hash(readFileSync(path)), path).toBe(inventory[path]);\n",
        "after": "    for (const path of tests) expect(hash(readCourse360BlockToolsHistoricalSource(path)), path).toBe(inventory[path]);\n"
      }
    ]
  },
  {
    "path": "server/course360LaunchForms360Preservation.ts",
    "baselineSha256": "d974ba88a63e575c49b298dd4e04463abb84cb4553ce2640f96658eee2f6f453",
    "approvedSha256": "207fad89094cc321d4a8e4fc6404a70444d9cccf449a8bd800c1deefd63bb60d",
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { restoreCourse360BlockToolsSource } from \"./course360LaunchBlockToolsPreservation\";\n"
      },
      {
        "start": 107,
        "end": 108,
        "before": "",
        "after": "  source = restoreCourse360BlockToolsSource(path, source);\n"
      }
    ]
  },
  {
    "path": "server/course360LaunchSchoolCommerceLanding.test.tsx",
    "baselineSha256": "d88d670a15873ef1e425152d990014ec90ef83383f18a1368cc71ffc3a21ff9a",
    "approvedSha256": "173d2a6e92396c0471defbb4a3f3719650d9f1d665bdee75dc04fe860c677c18",
    "edits": [
      {
        "start": 2,
        "end": 5,
        "before": "",
        "after": "import { Course360LandingReviewSamples } from \"../client/src/components/Course360LandingReviewSamples\";\nimport { Course360BlockVisibilityEditor, Course360BlockVisibilityEditorContext, Course360PublishedBlockBoundary } from \"../client/src/components/Course360BlockVisibility\";\nimport { Course360PublishedBlockInstance, Course360PublishedBlockInstanceContext } from \"../client/src/components/Course360PublishedVisibilityAdapters\";\n"
      },
      {
        "start": 65,
        "end": 67,
        "before": "",
        "after": "  Course360LandingReviewSamples,\n  useContext: React.useContext, Course360BlockVisibilityEditor, Course360BlockVisibilityEditorContext, Course360PublishedBlockBoundary, Course360PublishedBlockInstance, Course360PublishedBlockInstanceContext,\n"
      }
    ]
  },
  {
    "path": "server/course360LaunchWebinarPreservation.test.ts",
    "baselineSha256": "aa9fa3d759204ba440a832a50800955fbfcb18440d729d3053b42720db93a528",
    "approvedSha256": "2e3b0136e26ca5538242aa95fd6d2c42a564f96f9fc5138cb86800f4b2852861",
    "edits": [
      {
        "start": 0,
        "end": 8,
        "before": "",
        "after": "import { restoreCourse360BlockToolsSource } from \"./course360LaunchBlockToolsPreservation\";\nconst readCourse360BlockToolsHistoricalSource = (path: string) => restoreCourse360BlockToolsSource(path, readFileSync(path, \"utf8\"));\n// Preserve raw binary inventory bytes; only changed, strictly owned text is reconstructed.\nconst readCourse360BlockToolsHistoricalBytes = (path: string) => {\n  const bytes = readFileSync(path), source = bytes.toString(\"utf8\");\n  const historical = restoreCourse360BlockToolsSource(path, source);\n  return historical === source ? bytes : Buffer.from(historical, \"utf8\");\n};\n"
      },
      {
        "start": 81,
        "end": 82,
        "before": "      const current = readFileSync(path);\n",
        "after": "      const current = readCourse360BlockToolsHistoricalBytes(path);\n"
      },
      {
        "start": 89,
        "end": 90,
        "before": "    for (const path of tests) expect(hash(readFileSync(path)), path).toBe(inventory[path]);\n",
        "after": "    for (const path of tests) expect(hash(readCourse360BlockToolsHistoricalSource(path)), path).toBe(inventory[path]);\n"
      }
    ]
  },
  {
    "path": "server/course360MobileSyncPreservation.ts",
    "baselineSha256": "4009ed8370e45631e14018e22ce381b63f1829d478c4f09cd179465948e23e80",
    "approvedSha256": "bcbc7c28c60ecdbaaf0be2be07428e9a7872fbc3249465d5d760afad266639a5",
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { restoreCourse360BlockToolsSource } from \"./course360LaunchBlockToolsPreservation\";\n"
      },
      {
        "start": 47,
        "end": 48,
        "before": "",
        "after": "  text = restoreCourse360BlockToolsSource(path, text);\n"
      }
    ]
  },
  {
    "path": "server/routers/lmsQuizLandingRouter.ts",
    "baselineSha256": "6c81943cd16fef9383c1937588509fe7318b38368df9622595d4a4f0a4727287",
    "approvedSha256": "3668c6819346dabbfa9b2855fcad9c328140ceaa3038463caabdbf075c252ebf",
    "edits": [
      {
        "start": 19,
        "end": 20,
        "before": "",
        "after": "import { course360LandingBlockAiRouter } from \"./course360LandingBlockAiRouter\";\n"
      },
      {
        "start": 153,
        "end": 154,
        "before": "",
        "after": "  aiReformatLandingBlock: course360LandingBlockAiRouter._def.procedures.aiReformatLandingBlock,\n"
      },
      {
        "start": 1063,
        "end": 1064,
        "before": "",
        "after": "  aiReformatLandingBlock: course360LandingBlockAiRouter._def.procedures.aiReformatLandingBlock,\n"
      }
    ]
  }
]);
export const COURSE360_BLOCK_TOOLS_NEW_PINS: readonly NewPin[] = deepFreeze([
  {
    "path": "client/src/components/Course360BlockVisibility.tsx",
    "approvedSha256": "ccf3e9e4480ee72473ad3ffe3f0fcf17af447b03fc9694da83ad2c303f628da8"
  },
  {
    "path": "client/src/components/Course360BlockVisibilityIntegration.tsx",
    "approvedSha256": "c1c25e2464df35d5e7c011de5afecae73bc910a76dd45c9fe1ae881f1094c651"
  },
  {
    "path": "client/src/components/Course360LandingBlockAi.tsx",
    "approvedSha256": "20f148a877231442c7ba8d85f5fc9cb8754c142bc41c3adcf2c2f9256407112f"
  },
  {
    "path": "client/src/components/Course360LandingReviewSamples.tsx",
    "approvedSha256": "56008cd4956b264815cf61efd012d7d74a0d34b90160965f6bea01da1802ca8b"
  },
  {
    "path": "client/src/components/Course360PublishedVisibilityAdapters.tsx",
    "approvedSha256": "abf103a7322a046223034860e2914b4c0a08f3369aa812757e47c888c2de0b05"
  },
  {
    "path": "server/course360LaunchBlockVisibility.test.tsx",
    "approvedSha256": "a45617f816934b3644c4af548de0ce8dbb9d22c35b0c009a6f9db20b76642f56"
  },
  {
    "path": "server/course360LaunchEmailVisibilityExclusion.test.tsx",
    "approvedSha256": "3c6d0a306b8c12d72d5f8360d75c17f02d163f44e5a654db6fe88558fa860ff8"
  },
  {
    "path": "server/course360LaunchLandingBlockAi.test.ts",
    "approvedSha256": "05c45dac5279522bfd330f712dc15d82fabd20598ae67b7710076bf98448daf7"
  },
  {
    "path": "server/course360LaunchLandingBlockAiUi.test.tsx",
    "approvedSha256": "f3c45ee5b43bb02fa1b523c956ea01c35573a0dc88140f242c50bf27ed01eaf0"
  },
  {
    "path": "server/course360LaunchLandingReviewSampleRendering.test.tsx",
    "approvedSha256": "e6da0d296c9374cf008cd64b9a4818a6a1188fbd7df88f4f0b3d36adcece41c0"
  },
  {
    "path": "server/course360LaunchLandingReviewSampleUi.test.tsx",
    "approvedSha256": "db5b1795b1464239425a6946f546ea5d4339d472ce1db103f0e2bbd890c885aa"
  },
  {
    "path": "server/course360LaunchLandingReviewSamples.test.ts",
    "approvedSha256": "2c569c920f596a8565a7fe95e27352d77fd3232eae6480683ab87aff8cf74566"
  },
  {
    "path": "server/course360LaunchLearnerVisibility.test.tsx",
    "approvedSha256": "1e7292eaaf9d5810fbf28f3fa22e73557aed67dec4cf97689a08548ea76e9f7a"
  },
  {
    "path": "server/course360LaunchPublishedVisibility.test.tsx",
    "approvedSha256": "46317786deb1c9ecdde2b42c1776f2dd66c94ec7fd3eb0dc3d5a99ff115527ac"
  },
  {
    "path": "server/lib/course360LandingBlockAi.ts",
    "approvedSha256": "fd99122bae7a6c03df942c8c22e53538e0e2d82015fc67c3a0613cfe6ab8f472"
  },
  {
    "path": "server/routers/course360LandingBlockAiRouter.ts",
    "approvedSha256": "c37a10c6d7dc47580712827f0766fe0778d3873cacfd45df8aec09c85725841e"
  },
  {
    "path": "shared/course360BlockVisibility.ts",
    "approvedSha256": "295871b3b4cc75d45c9d0fb59c74c9190e1b02651fa46f911799e9acab5f63a5"
  },
  {
    "path": "shared/course360LandingBlockAi.ts",
    "approvedSha256": "f3106feffeb41f3d1c8f27a13be04772c9610b715080f67ebc26da98408577af"
  },
  {
    "path": "shared/course360LandingReviewSamples.ts",
    "approvedSha256": "da5e5a82f8d13eae0de62c73b7e3a0fad9e978bb379dc5cefd0337fe89163544"
  }
]);
export const COURSE360_BLOCK_TOOLS_HISTORICAL_STATES: readonly HistoricalPin[] = deepFreeze([
  {
    "path": "client/src/pages/admin/LandingPageBuilder.tsx",
    "sha256": "11dd04ad7a80dd3a83708e8b5a3e8dfb1eaceff1321f8bcd4ecf7c4ace25d449",
    "pinnedBy": "server/fixtures/course360MobileEditorInverse.json",
    "pinExport": "files",
    "pinField": "baselineSha256"
  },
  {
    "path": "client/src/pages/admin/LandingPageBuilder.tsx",
    "sha256": "3f5e77c0e49d263bc943be3cd844e0511141debebd2e5e969020273c0619d295",
    "pinnedBy": "server/fixtures/course360MobileEditorInverse.json",
    "pinExport": "files",
    "pinField": "approvedSha256"
  },
  {
    "path": "client/src/pages/admin/LandingPageBuilder.tsx",
    "sha256": "3f5e77c0e49d263bc943be3cd844e0511141debebd2e5e969020273c0619d295",
    "pinnedBy": "server/fixtures/course360MobileSyncInverse.json",
    "pinExport": "files",
    "pinField": "baselineSha256"
  },
  {
    "path": "client/src/pages/lms/CourseLanding.tsx",
    "sha256": "1963eeaa788c2f526f3d189615ba04a2107b6c0a1158a51a5ad75a8aee2089c0",
    "pinnedBy": "server/course360LaunchContinuationPreservation.ts",
    "pinExport": "COURSE360_CONTINUATION_INVERSES",
    "pinField": "downstreamSha256"
  },
  {
    "path": "client/src/pages/lms/CourseLanding.tsx",
    "sha256": "1963eeaa788c2f526f3d189615ba04a2107b6c0a1158a51a5ad75a8aee2089c0",
    "pinnedBy": "server/course360LaunchRepairPreservation.ts",
    "pinExport": "COURSE360_LAUNCH_REPAIR_INVERSES",
    "pinField": "baselineSha256"
  },
  {
    "path": "client/src/pages/lms/CourseLanding.tsx",
    "sha256": "1963eeaa788c2f526f3d189615ba04a2107b6c0a1158a51a5ad75a8aee2089c0",
    "pinnedBy": "server/course360LaunchSchoolCommercePreservation.ts",
    "pinExport": "course360LaunchSchoolCommercePreservation",
    "pinField": "baselineSha256"
  },
  {
    "path": "client/src/pages/lms/CourseLanding.tsx",
    "sha256": "6a3449f75a84f322a9b5018e629f1740f5c35f17d6ae391d8e2ed87e0b29bc54",
    "pinnedBy": "server/course360LaunchContinuationPreservation.ts",
    "pinExport": "COURSE360_CONTINUATION_INVERSES",
    "pinField": "baselineSha256"
  },
  {
    "path": "client/src/pages/lms/CourseLanding.tsx",
    "sha256": "6a3449f75a84f322a9b5018e629f1740f5c35f17d6ae391d8e2ed87e0b29bc54",
    "pinnedBy": "server/course360LaunchContinuationPreservation.ts",
    "pinExport": "COURSE360_CONTINUATION_INVERSES",
    "pinField": "downstreamSha256"
  },
  {
    "path": "client/src/pages/lms/CourseLanding.tsx",
    "sha256": "6a3449f75a84f322a9b5018e629f1740f5c35f17d6ae391d8e2ed87e0b29bc54",
    "pinnedBy": "server/course360LaunchRepairPreservation.ts",
    "pinExport": "COURSE360_LAUNCH_REPAIR_INVERSES",
    "pinField": "approvedSha256"
  },
  {
    "path": "client/src/pages/lms/CourseLanding.tsx",
    "sha256": "6a3449f75a84f322a9b5018e629f1740f5c35f17d6ae391d8e2ed87e0b29bc54",
    "pinnedBy": "server/course360LaunchSchoolCommercePreservation.ts",
    "pinExport": "course360LaunchSchoolCommercePreservation",
    "pinField": "repairedSha256"
  },
  {
    "path": "client/src/pages/lms/CoursePlayer.tsx",
    "sha256": "23e8b4092900fe23c433f089c8eea4c6497ea364760815187b51f3479696c084",
    "pinnedBy": "server/course360LaunchLmsPreservation.ts",
    "pinExport": "COURSE360_LAUNCH_LMS_INVERSES",
    "pinField": "baselineSha256"
  },
  {
    "path": "client/src/pages/lms/CoursePlayer.tsx",
    "sha256": "23e8b4092900fe23c433f089c8eea4c6497ea364760815187b51f3479696c084",
    "pinnedBy": "server/course360LaunchRepairPreservation.ts",
    "pinExport": "COURSE360_LAUNCH_REPAIR_INVERSES",
    "pinField": "baselineSha256"
  },
  {
    "path": "client/src/pages/lms/LandingPageBuilder.tsx",
    "sha256": "059d77a951859ac626c83b3e3ae6ee0fb92ee118e06e0afce0e405d13033b5f0",
    "pinnedBy": "server/fixtures/course360MobileEditorInverse.json",
    "pinExport": "files",
    "pinField": "approvedSha256"
  },
  {
    "path": "client/src/pages/lms/LandingPageBuilder.tsx",
    "sha256": "059d77a951859ac626c83b3e3ae6ee0fb92ee118e06e0afce0e405d13033b5f0",
    "pinnedBy": "server/fixtures/course360MobileSyncInverse.json",
    "pinExport": "files",
    "pinField": "baselineSha256"
  },
  {
    "path": "client/src/pages/lms/LandingPageBuilder.tsx",
    "sha256": "561f1e9751b2c0f83dc7a657d156e0b5d61b5750a3fcffd2f2ee6c8defc2ec32",
    "pinnedBy": "server/fixtures/course360MobileEditorInverse.json",
    "pinExport": "files",
    "pinField": "baselineSha256"
  },
  {
    "path": "server/course360LandingRendering.test.ts",
    "sha256": "30a6d36b7059c9cabd8b5d657a1e76ecf56caff3dbc6edcf315a6e88c09d4718",
    "pinnedBy": "server/course360LaunchContinuationPreservation.ts",
    "pinExport": "COURSE360_CONTINUATION_INVERSES",
    "pinField": "downstreamSha256"
  },
  {
    "path": "server/course360LandingRendering.test.ts",
    "sha256": "30a6d36b7059c9cabd8b5d657a1e76ecf56caff3dbc6edcf315a6e88c09d4718",
    "pinnedBy": "server/course360LaunchRepairIntegrationPreservation.ts",
    "pinExport": "COURSE360_LAUNCH_REPAIR_INTEGRATION_INVERSES",
    "pinField": "baselineSha256"
  },
  {
    "path": "server/course360LandingRendering.test.ts",
    "sha256": "30a6d36b7059c9cabd8b5d657a1e76ecf56caff3dbc6edcf315a6e88c09d4718",
    "pinnedBy": "server/course360LaunchRepairPreservation.ts",
    "pinExport": "COURSE360_LAUNCH_REPAIR_INVERSES",
    "pinField": "baselineSha256"
  },
  {
    "path": "server/course360LandingRendering.test.ts",
    "sha256": "9139ec794891432d5f9039416d8f7fefce6d6e65dec0742d3addcb4d0b805833",
    "pinnedBy": "server/course360LaunchContinuationPreservation.ts",
    "pinExport": "COURSE360_CONTINUATION_INVERSES",
    "pinField": "baselineSha256"
  },
  {
    "path": "server/course360LandingRendering.test.ts",
    "sha256": "9139ec794891432d5f9039416d8f7fefce6d6e65dec0742d3addcb4d0b805833",
    "pinnedBy": "server/course360LaunchContinuationPreservation.ts",
    "pinExport": "COURSE360_CONTINUATION_INVERSES",
    "pinField": "downstreamSha256"
  },
  {
    "path": "server/course360LandingRendering.test.ts",
    "sha256": "9139ec794891432d5f9039416d8f7fefce6d6e65dec0742d3addcb4d0b805833",
    "pinnedBy": "server/course360LaunchRepairIntegrationPreservation.ts",
    "pinExport": "COURSE360_LAUNCH_REPAIR_INTEGRATION_INVERSES",
    "pinField": "approvedSha256"
  },
  {
    "path": "server/course360LandingRendering.test.ts",
    "sha256": "9139ec794891432d5f9039416d8f7fefce6d6e65dec0742d3addcb4d0b805833",
    "pinnedBy": "server/course360LaunchRepairPreservation.ts",
    "pinExport": "COURSE360_LAUNCH_REPAIR_INVERSES",
    "pinField": "approvedSha256"
  },
  {
    "path": "server/course360LaunchSchoolCommerceLanding.test.tsx",
    "sha256": "3e0ef7363a00f36caebb21066fa642e454d1ecd27a6f643ad1da5830a2c287e5",
    "pinnedBy": "server/course360LaunchContinuationPreservation.ts",
    "pinExport": "COURSE360_CONTINUATION_INVERSES",
    "pinField": "baselineSha256"
  },
  {
    "path": "server/routers/lmsQuizLandingRouter.ts",
    "sha256": "1e27e6fa9aaef6a0b86168cbe3b0f77e3037115c209299c97cfbcd4c7b5b0bfd",
    "pinnedBy": "server/course360LaunchLmsPreservation.ts",
    "pinExport": "COURSE360_LAUNCH_LMS_INVERSES",
    "pinField": "baselineSha256"
  },
  {
    "path": "server/routers/lmsQuizLandingRouter.ts",
    "sha256": "1e27e6fa9aaef6a0b86168cbe3b0f77e3037115c209299c97cfbcd4c7b5b0bfd",
    "pinnedBy": "server/course360LaunchRepairPreservation.ts",
    "pinExport": "COURSE360_LAUNCH_REPAIR_INVERSES",
    "pinField": "baselineSha256"
  }
]);
const hash = (source: string) => createHash("sha256").update(source, "utf8").digest("hex");
const sourceLines = (source: string) => source.match(/[^\n]*\n|[^\n]+$/g) ?? [];
export function restoreCourse360BlockToolsSource(path: string, source: string): string {
  const record = COURSE360_BLOCK_TOOLS_INVERSES.find(row => row.path === path);
  const pin = COURSE360_BLOCK_TOOLS_NEW_PINS.find(row => row.path === path);
  if (!record && !pin) return source;
  const digest = hash(source);
  if (pin) {
    if (digest !== pin.approvedSha256) throw new Error(`Unexpected new block-tools source bytes: ${path}`);
    return source;
  }
  if (!record) throw new Error(`Invalid block-tools record: ${path}`);
  if (digest === record.baselineSha256) return source;
  if (COURSE360_BLOCK_TOOLS_HISTORICAL_STATES.some(row => row.path === path && row.sha256 === digest)) return source;
  if (digest !== record.approvedSha256) throw new Error(`Unexpected block-tools source bytes: ${path}`);
  const lines = sourceLines(source);
  for (const edit of [...record.edits].reverse()) {
    if (lines.slice(edit.start, edit.end).join("") !== edit.after) throw new Error(`Unexpected block-tools source fragment: ${path}`);
    lines.splice(edit.start, edit.end - edit.start, ...sourceLines(edit.before));
  }
  const restored = lines.join("");
  if (hash(restored) !== record.baselineSha256) throw new Error(`Block-tools baseline reconstruction mismatch: ${path}`);
  return restored;
}
