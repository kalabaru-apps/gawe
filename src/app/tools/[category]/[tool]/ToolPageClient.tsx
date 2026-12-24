'use client'

import { useEffect, useMemo, useCallback, type ComponentType } from 'react'
import dynamic from 'next/dynamic'
import type { ToolProps, ToolDefinition, CategoryDefinition, CategoryId } from '@/types'
import { useHistory } from '@/hooks/useHistory'
import { useToolState } from '@/hooks/useToolState'
import { usePreferences } from '@/hooks/usePreferences'
import { ToolHeader } from '@/components/shell/ToolHeader'
import { ToolPlaceholder } from '@/components/shell/ToolPlaceholder'
import { analytics } from '@/lib/analytics'
import { domainOf } from '@/config/domains'

type ToolLoader = () => Promise<{ default: ComponentType<ToolProps> }>

const toolMap: Partial<Record<CategoryId, Record<string, ToolLoader>>> = {
  encoding: {
    'json-formatter': () => import('@/components/tools/encoding/JsonFormatter'),
    'json-converter': () => import('@/components/tools/encoding/DataConverter'),
    'base64': () => import('@/components/tools/encoding/Base64'),
    'url-html-encode': () => import('@/components/tools/encoding/UrlHtmlEncode'),
    'code-beautifier': () => import('@/components/tools/encoding/CodeBeautifier'),
    'case-converter': () => import('@/components/tools/encoding/CaseConverter'),
    'line-tools': () => import('@/components/tools/encoding/LineTools'),
    'string-tools': () => import('@/components/tools/encoding/StringTools'),
    'sql-formatter': () => import('@/components/tools/encoding/SqlFormatter'),
    'schema-generator': () => import('@/components/tools/encoding/SchemaGenerator'),
    'csv-merger': () => import('@/components/tools/encoding/CsvMerger'),
    'morse-code': () => import('@/components/tools/encoding/MorseCode'),
  },
  dev: {
    'regex-tester': () => import('@/components/tools/dev/RegexTester'),
    'cron-builder': () => import('@/components/tools/dev/CronBuilder'),
    'timestamp-converter': () => import('@/components/tools/dev/TimestampConverter'),
    'base-converter': () => import('@/components/tools/dev/BaseConverter'),
    'color-converter': () => import('@/components/tools/dev/ColorConverter'),
    'fake-data-generator': () => import('@/components/tools/dev/FakeDataGenerator'),
    'text-diff': () => import('@/components/tools/dev/TextDiff'),
    'markdown-converter': () => import('@/components/tools/dev/MarkdownConverter'),
    'markdown-editor': () => import('@/components/tools/dev/MarkdownEditor'),
    'lorem-ipsum': () => import('@/components/tools/dev/LoremIpsum'),
    'http-reference': () => import('@/components/tools/dev/HttpReference'),
    'curl-to-code': () => import('@/components/tools/dev/CurlToCode'),
    'api-tester': () => import('@/components/tools/dev/ApiTester'),
    'protobuf-inspector': () => import('@/components/tools/dev/ProtobufInspector'),
    'ktp-mock-generator': () => import('@/components/tools/dev/KtpMockGenerator'),
    'subnet-calculator': () => import('@/components/tools/dev/SubnetCalculator'),
    'linux-permissions': () => import('@/components/tools/dev/LinuxPermissions'),
  },
  crypto: {
    'hash-generator': () => import('@/components/tools/crypto/HashGenerator'),
    'password-generator': () => import('@/components/tools/crypto/PasswordGenerator'),
    'bcrypt': () => import('@/components/tools/crypto/Bcrypt'),
    'aes-encrypt': () => import('@/components/tools/crypto/AesEncrypt'),
    'jwt-decoder': () => import('@/components/tools/crypto/JwtDecoder'),
    'uuid-ulid': () => import('@/components/tools/crypto/UuidUlid'),
    'totp': () => import('@/components/tools/crypto/Totp'),
    'qr-code': () => import('@/components/tools/crypto/QrCode'),
  },
  office: {
    'pomodoro': () => import('@/components/tools/office/Pomodoro'),
    'timezone-clock': () => import('@/components/tools/office/TimezoneClock'),
    'unit-converter': () => import('@/components/tools/office/UnitConverter'),
    'date-calculator': () => import('@/components/tools/office/DateCalculator'),
    'csv-editor': () => import('@/components/tools/office/CsvEditor'),
    'word-counter': () => import('@/components/tools/office/WordCounter'),
    'scratchpad': () => import('@/components/tools/office/Scratchpad'),
    'meeting-cost': () => import('@/components/tools/office/MeetingCost'),
    'pastebin': () => import('@/components/tools/office/Pastebin'),
    'task-tracker': () => import('@/components/tools/office/TaskTracker'),
    'session-timer': () => import('@/components/tools/office/SessionTimer'),
    'text-cleaner': () => import('@/components/tools/office/TextCleaner'),
    'speech-timer': () => import('@/components/tools/office/SpeechTimer'),
    'hours-calculator': () => import('@/components/tools/office/HoursCalculator'),
    'income-tax-calculator': () => import('@/components/tools/office/IncomeTaxCalculator'),
    'ppn-calculator': () => import('@/components/tools/office/VatCalculator'),
    'loan-calculator': () => import('@/components/tools/office/LoanCalculator'),
    'bill-splitter': () => import('@/components/tools/office/BillSplitter'),
    'random-picker': () => import('@/components/tools/office/RandomPicker'),
  },
  visual: {
    'css-generators': () => import('@/components/tools/visual/CssGenerators'),
    'whiteboard': () => import('@/components/tools/visual/Whiteboard'),
    'mermaid': () => import('@/components/tools/visual/MermaidDiagram'),
    'color-palette': () => import('@/components/tools/visual/ColorPalette'),
    'screenshot-frame': () => import('@/components/tools/visual/ScreenshotFrame'),
    'og-card': () => import('@/components/tools/visual/OgCardMaker'),
    'monogram-logo': () => import('@/components/tools/visual/MonogramLogo'),
    'color-tokens': () => import('@/components/tools/visual/ColorRampTokens'),
    'csslayout': () => import('@/components/tools/visual/CssLayoutBuilder'),
    'cssanim': () => import('@/components/tools/visual/KeyframeStudio'),
    'meshgrad': () => import('@/components/tools/visual/MeshGradientStudio'),
    'colorblind': () => import('@/components/tools/visual/ColorblindAuditor'),
    'typescale': () => import('@/components/tools/visual/TypeScaleLab'),
    'spirograph': () => import('@/components/tools/visual/SpirographStudio'),
    'voronoi': () => import('@/components/tools/visual/VoronoiStudio'),
    'lsystem': () => import('@/components/tools/visual/LSystemStudio'),
    'mandala': () => import('@/components/tools/visual/MandalaPainter'),
    'lottie': () => import('@/components/tools/visual/LottiePlayer'),
    'glsl': () => import('@/components/tools/visual/ShaderStudio'),
    'tracer': () => import('@/components/tools/visual/VectorTracer'),
    'fontlab': () => import('@/components/tools/visual/FontLab'),
    'aspectcalc': () => import('@/components/tools/visual/AspectDpiCalc'),
    'wireframe': () => import('@/components/tools/visual/WireframeBuilder'),
    'asciitree': () => import('@/components/tools/visual/AsciiStudio'),
    'flowfield': () => import('@/components/tools/visual/FlowFieldStudio'),
    'stringart': () => import('@/components/tools/visual/StringArt'),
    'ebru': () => import('@/components/tools/visual/EbruMarbling'),
    'flipbook': () => import('@/components/tools/visual/FlipbookAnimator'),
    'svgstudio': () => import('@/components/tools/visual/SvgStudio'),
    'bezierclip': () => import('@/components/tools/visual/BezierClipStudio'),
    'svgwaves': () => import('@/components/tools/visual/WaveBlobGenerator'),
    'iconbundle': () => import('@/components/tools/visual/IconBundler'),
    'cmykproof': () => import('@/components/tools/visual/CmykProof'),
    'printbleed': () => import('@/components/tools/visual/PrintBleed'),
    'qrart': () => import('@/components/tools/visual/QrArt'),
    'flowchart': () => import('@/components/tools/visual/FlowchartEditor'),
    'floorplan': () => import('@/components/tools/visual/FloorPlanner'),
    'isosketch': () => import('@/components/tools/visual/IsoSketch'),
  },
  image: {
    'image-converter': () => import('@/components/tools/image/ImageConverter'),
    'image-resize': () => import('@/components/tools/image/ImageResize'),
    'svg-tools': () => import('@/components/tools/image/SvgTools'),
    'image-base64': () => import('@/components/tools/image/ImageBase64'),
    'exif-remover': () => import('@/components/tools/image/ExifRemover'),
    'image-annotator': () => import('@/components/tools/visual/ImageAnnotator'),
    'watermark-studio': () => import('@/components/tools/visual/WatermarkStudio'),
    'photo-redact': () => import('@/components/tools/visual/PhotoRedact'),
    'avatar-cropper': () => import('@/components/tools/visual/AvatarCropper'),
    'image-diff': () => import('@/components/tools/visual/ImageDiff'),
    'color-histogram': () => import('@/components/tools/visual/ColorHistogram'),
    'dither-lab': () => import('@/components/tools/visual/DitherLab'),
    'renamer': () => import('@/components/tools/image/BatchRenamer'),
    'imagestudio': () => import('@/components/tools/image/PhotoEditor'),
    'bgremove': () => import('@/components/tools/image/BackgroundRemover'),
    'collage': () => import('@/components/tools/image/CollageMaker'),
    'imgsplit': () => import('@/components/tools/image/ImageSplitter'),
    'idphoto': () => import('@/components/tools/image/IdPhotoMaker'),
    'imgtargetkb': () => import('@/components/tools/image/TargetSizeCompressor'),
    'faviconpack': () => import('@/components/tools/image/FaviconPack'),
    'imgupscale': () => import('@/components/tools/image/ImageUpscaler'),
    'rectify': () => import('@/components/tools/image/DocumentScanner'),
    'lutgrade': () => import('@/components/tools/image/ColorGrader'),
  },
  pdf: {
    'pdf-formatting': () => import('@/components/tools/pdf/PdfFormatting'),
    'pdf-sign': () => import('@/components/tools/pdf/PdfSign'),
    'pdf-compress': () => import('@/components/tools/pdf/PdfCompress'),
    'pdf-image-converter': () => import('@/components/tools/pdf/PdfImageConverter'),
    'pdfredact': () => import('@/components/tools/pdf/PdfRedact'),
    'pdfform': () => import('@/components/tools/pdf/PdfForm'),
    'pdfsignverify': () => import('@/components/tools/pdf/PdfSignInspector'),
    'pdfdiff': () => import('@/components/tools/pdf/PdfCompare'),
    'pdforganize': () => import('@/components/tools/pdf/PdfOrganizer'),
    'pdfstamp': () => import('@/components/tools/pdf/PdfStamp'),
    'pdfnup': () => import('@/components/tools/pdf/PdfNup'),
  },
  docs: {
    'resume': () => import('@/components/tools/documents/ResumeBuilder'),
    'resumematch': () => import('@/components/tools/documents/ResumeMatcher'),
    'coverletter': () => import('@/components/tools/documents/CoverLetter'),
    'invoice': () => import('@/components/tools/documents/InvoiceEditor'),
    'mailmerge': () => import('@/components/tools/documents/MailMerge'),
    'certmaker': () => import('@/components/tools/documents/CertificateMaker'),
    'emailsig': () => import('@/components/tools/documents/EmailSignature'),
    'mdtable': () => import('@/components/tools/documents/TableStudio'),
    'marpdeck': () => import('@/components/tools/documents/SlideDeck'),
    'bizcard': () => import('@/components/tools/documents/BusinessCards'),
    'ics2pdf': () => import('@/components/tools/documents/IcsPlanner'),
  },
  education: {
    'quadratic-solver': () => import('@/components/tools/education/QuadraticSolver'),
    'matrix-calculator': () => import('@/components/tools/education/MatrixCalculator'),
    'scientific-calculator': () => import('@/components/tools/education/ScientificCalculator'),
    'statistics-calculator': () => import('@/components/tools/education/StatisticsCalculator'),
    'molar-mass': () => import('@/components/tools/education/MolarMassCalculator'),
    'physics-solver': () => import('@/components/tools/education/PhysicsSolver'),
    'gpa-calculator': () => import('@/components/tools/education/GpaCalculator'),
    'fraction-calculator': () => import('@/components/tools/education/FractionCalculator'),
    'citations': () => import('@/components/tools/documents/CitationManager'),
    'grapher': () => import('@/components/tools/education/FunctionGrapher'),
    'calculus': () => import('@/components/tools/education/CalculusLab'),
    'odelab': () => import('@/components/tools/education/OdeLab'),
    'simplex': () => import('@/components/tools/education/SimplexLab'),
    'probtests': () => import('@/components/tools/education/ProbabilityTests'),
    'curvefit': () => import('@/components/tools/education/CurveFit'),
    'abtest': () => import('@/components/tools/education/AbTestLab'),
    'forecast': () => import('@/components/tools/education/TimeSeriesForecast'),
    'bayesupdate': () => import('@/components/tools/education/BayesUpdater'),
    'chartbuilder': () => import('@/components/tools/education/ChartBuilder'),
    'pivot': () => import('@/components/tools/education/PivotTable'),
    'kmeans': () => import('@/components/tools/education/KMeansPca'),
    'rocurve': () => import('@/components/tools/education/RocLab'),
    'netgraph': () => import('@/components/tools/education/NetworkGraph'),
    'numtheory': () => import('@/components/tools/education/NumberTheoryLab'),
    'markov': () => import('@/components/tools/education/MarkovLab'),
    'queueing': () => import('@/components/tools/education/QueueingLab'),
    'logiclab': () => import('@/components/tools/education/LogicLab'),
    'automata': () => import('@/components/tools/education/CellularAutomata'),
    'epicycles': () => import('@/components/tools/education/EpicycleDrawer'),
    'fractal': () => import('@/components/tools/education/FractalExplorer'),
    'attractors': () => import('@/components/tools/education/AttractorLab'),
    'geometry': () => import('@/components/tools/education/GeometryLab'),
    'ptable': () => import('@/components/tools/education/PeriodicTable'),
    'eqbalance': () => import('@/components/tools/education/EquationBalancer'),
    'dnalab': () => import('@/components/tools/education/DnaLab'),
    'flashcards': () => import('@/components/tools/education/Flashcards'),
    'electronics': () => import('@/components/tools/education/ElectronicsLab'),
    'projectile': () => import('@/components/tools/education/ProjectileLab'),
    'efield': () => import('@/components/tools/education/ElectricFieldLab'),
    'wavetank': () => import('@/components/tools/education/WaveTank'),
    'nbody': () => import('@/components/tools/education/NBodyLab'),
    'beamlab': () => import('@/components/tools/education/BeamLab'),
    'orbital': () => import('@/components/tools/education/OrbitalLab'),
    'skycalc': () => import('@/components/tools/education/SkyCalc'),
    'epidemic': () => import('@/components/tools/education/EpidemicLab'),
    'lotka': () => import('@/components/tools/education/EcosystemLab'),
  },
  lifestyle: {
    'wellness': () => import('@/components/tools/lifestyle/HiitTimer'),
    'mealmacro': () => import('@/components/tools/lifestyle/MacroPlanner'),
    'bodycalc': () => import('@/components/tools/lifestyle/BodyCalc'),
    'workout': () => import('@/components/tools/lifestyle/StrengthLog'),
    'sleepcycle': () => import('@/components/tools/lifestyle/CaffeineSleep'),
    'coffeebrew': () => import('@/components/tools/lifestyle/PourOverCalc'),
    'habits': () => import('@/components/tools/lifestyle/HabitStreaks'),
    'solar': () => import('@/components/tools/lifestyle/Solar'),
    'kwhcalc': () => import('@/components/tools/lifestyle/KwhCalc'),
    'print3d': () => import('@/components/tools/lifestyle/Print3d'),
    'photocalc': () => import('@/components/tools/lifestyle/PhotoCalc'),
    'autolog': () => import('@/components/tools/lifestyle/AutoLog'),
    'homeinv': () => import('@/components/tools/lifestyle/HomeInventory'),
    'gardencalc': () => import('@/components/tools/lifestyle/GardenBed'),
    'journal': () => import('@/components/tools/lifestyle/DailyJournal'),
    'recipes': () => import('@/components/tools/lifestyle/RecipeScaler'),
    'packlist': () => import('@/components/tools/lifestyle/PackWeight'),
    'travelkit': () => import('@/components/tools/lifestyle/TravelKit'),
    'passportcheck': () => import('@/components/tools/lifestyle/SchengenCheck'),
    'braillelab': () => import('@/components/tools/lifestyle/BrailleLab'),
    'petcalc': () => import('@/components/tools/lifestyle/PetCalc'),
    'dicelab': () => import('@/components/tools/lifestyle/DiceLab'),
    'bracket': () => import('@/components/tools/lifestyle/Bracket'),
    'prepcard': () => import('@/components/tools/lifestyle/PrepCard'),
    'sizeconv': () => import('@/components/tools/lifestyle/SizeConverter'),
  },
}

interface ToolPageClientProps {
  tool: ToolDefinition
  category: CategoryDefinition
  toolSlug: string
  categorySlug: string
}

export function ToolPageClient({ tool, category, toolSlug, categorySlug }: ToolPageClientProps) {
  const { add: addHistory } = useHistory(tool.id)
  const { state: toolState, update: updateToolState } = useToolState(tool.id)
  const { addRecent } = usePreferences()

  useEffect(() => {
    addRecent(tool.id)
    analytics.toolView(categorySlug, toolSlug)
  }, [tool.id, addRecent, categorySlug, toolSlug])

  const handleOutput = useCallback((
    inputs: Record<string, unknown>,
    outputs: Record<string, unknown>
  ) => {
    addHistory(inputs, outputs)
    updateToolState(inputs)
    analytics.toolUse(categorySlug, toolSlug)
  }, [addHistory, updateToolState, categorySlug, toolSlug])

  const loader = toolMap[categorySlug as CategoryId]?.[toolSlug]

  const ToolComponent = useMemo(() => loader
    ? dynamic(loader, {
        ssr: false,
        loading: () => (
          <div className="flex items-center justify-center h-40 text-sm text-muted-foreground">
            Loading tool…
          </div>
        ),
      })
    : null,
  // loader is derived from static toolMap + route params : stable per page
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [toolSlug, categorySlug])

  return (
    <div data-domain={domainOf(tool.category, tool.id)} className="flex flex-col h-full">
      <ToolHeader tool={tool} category={category} />
      <div className="flex-1 min-h-0 overflow-auto">
        {ToolComponent ? (
          <ToolComponent
            onOutput={handleOutput}
            initialState={Object.keys(toolState).length > 0 ? toolState : undefined}
          />
        ) : (
          <ToolPlaceholder tool={tool} category={category} />
        )}
      </div>
    </div>
  )
}
