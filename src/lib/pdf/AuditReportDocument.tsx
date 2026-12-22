import "server-only";
import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import { DIMENSION_LABELS, ALL_DIMENSION_KEYS, getScoreBand } from "@/lib/scoring/dimensions";
import type { ConfidenceLevel, DimensionKey } from "@/types/database";
import { normalizeActionPlan } from "@/lib/report/actionPlan";
import { describeCoverage } from "@/lib/report/evidenceLimits";
import { attentionFindings } from "@/lib/report/findingsView";

// Brand colors from spec §8, expressed as static hex (react-pdf has no
// CSS custom property support).
const COLORS = {
  navy: "#0B1220",
  blue: "#2563EB",
  cyan: "#06B6D4",
  bg: "#F8FAFC",
  text: "#0F172A",
  textSecondary: "#64748B",
  border: "#E2E8F0",
};

const styles = StyleSheet.create({
  page: { padding: 40, fontSize: 10, fontFamily: "Helvetica", color: COLORS.text },
  coverPage: { padding: 60, backgroundColor: COLORS.navy, color: "#ffffff", justifyContent: "center" },
  coverTitle: { fontSize: 32, fontWeight: 700, marginBottom: 12 },
  coverSubtitle: { fontSize: 14, color: "#CBD5E1", marginBottom: 40 },
  coverMeta: { fontSize: 11, color: "#94A3B8" },
  header: { flexDirection: "row", justifyContent: "space-between", marginBottom: 16, paddingBottom: 8, borderBottom: `1px solid ${COLORS.border}` },
  headerBrand: { fontSize: 10, fontWeight: 700, color: COLORS.navy },
  footer: { position: "absolute", bottom: 24, left: 40, right: 40, flexDirection: "row", justifyContent: "space-between", fontSize: 8, color: COLORS.textSecondary },
  h1: { fontSize: 18, fontWeight: 700, marginTop: 18, marginBottom: 10, color: COLORS.navy },
  h2: { fontSize: 13, fontWeight: 700, marginTop: 14, marginBottom: 6, color: COLORS.navy },
  paragraph: { fontSize: 10, lineHeight: 1.5, marginBottom: 8, color: COLORS.text },
  scoreBlock: { alignItems: "center", marginVertical: 16 },
  scoreNumber: { fontSize: 40, fontWeight: 700, color: COLORS.navy },
  scoreBand: { fontSize: 12, color: COLORS.blue, marginTop: 4 },
  dimensionRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 6, borderBottom: `1px solid ${COLORS.border}` },
  dimensionLabel: { fontSize: 10, color: COLORS.text },
  dimensionScore: { fontSize: 10, fontWeight: 700, color: COLORS.navy },
  dimensionBlock: { paddingVertical: 6, borderBottom: `1px solid ${COLORS.border}` },
  dimensionSummary: { fontSize: 8.5, color: COLORS.textSecondary, marginTop: 3, lineHeight: 1.4 },
  dimensionMeta: { fontSize: 8, color: COLORS.textSecondary, marginTop: 2, textTransform: "capitalize" },
  findingItem: { marginBottom: 8 },
  planStep: { fontSize: 9, color: COLORS.text, marginTop: 2, marginLeft: 8 },
  planMeta: { fontSize: 8, color: COLORS.textSecondary, marginTop: 3, textTransform: "capitalize" },
  findingTitle: { fontSize: 10, fontWeight: 700, color: COLORS.text },
  findingDesc: { fontSize: 9, color: COLORS.textSecondary, marginTop: 2 },
  badge: { fontSize: 8, color: COLORS.textSecondary, marginBottom: 2 },
  disclaimer: { fontSize: 8, color: COLORS.textSecondary, lineHeight: 1.4, marginTop: 14, paddingTop: 8, borderTop: `1px solid ${COLORS.border}` },
});

export interface PdfFinding {
  dimension_key: DimensionKey;
  type: "strength" | "weakness" | "opportunity";
  title: string;
  description: string;
}

export interface PdfRecommendation {
  title: string;
  description: string;
  why_it_matters: string | null;
  action_steps: string[];
}

export interface AuditReportDocumentProps {
  brandName: string;
  auditType: "quick" | "deep";
  completedAt: string | null;
  overallScore: number | null;
  overallConfidence: ConfidenceLevel | null;
  executiveSummary: string | null;
  dimensions: { dimension_key: DimensionKey; score: number | null; confidence: ConfidenceLevel; summary: string | null }[];
  findings: PdfFinding[];
  recommendations: PdfRecommendation[];
  /** The stored plan_30_day JSON (fixFirst + week1..week4); shaped by normalizeActionPlan. */
  actionPlan30Day: unknown;
  /** Plain sentences about evidence that could not be obtained (see summarizeEvidenceLimits). */
  evidenceLimits?: string[];
}

function Header() {
  return (
    <View style={styles.header} fixed>
      <Text style={styles.headerBrand}>BrandSight</Text>
      <Text style={{ fontSize: 8, color: COLORS.textSecondary }}>Confidential marketing audit</Text>
    </View>
  );
}

function Footer() {
  return (
    <View style={styles.footer} fixed>
      <Text>BrandSight — See Your Brand Clearly</Text>
      <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </View>
  );
}

export function AuditReportDocument(props: AuditReportDocumentProps) {
  const {
    brandName,
    auditType,
    completedAt,
    overallScore,
    overallConfidence,
    executiveSummary,
    dimensions,
    findings,
    recommendations,
    actionPlan30Day,
    evidenceLimits = [],
  } = props;

  const strengths = findings.filter((f) => f.type === "strength").slice(0, 5);
  const weaknesses = attentionFindings(findings, 5);
  const dimensionByKey = new Map(dimensions.map((d) => [d.dimension_key, d]));
  const planSections = normalizeActionPlan(actionPlan30Day);
  const coverage = describeCoverage(dimensions, DIMENSION_LABELS, ALL_DIMENSION_KEYS);

  return (
    <Document title={`BrandSight Audit — ${brandName}`} author="BrandSight">
      {/* Cover */}
      <Page size="A4" style={styles.coverPage}>
        <Text style={styles.coverTitle}>BrandSight</Text>
        <Text style={styles.coverSubtitle}>Marketing Audit Report</Text>
        <Text style={{ fontSize: 20, marginBottom: 8 }}>{brandName}</Text>
        <Text style={styles.coverMeta}>{auditType === "deep" ? "Deep Audit" : "Quick Audit"}</Text>
        <Text style={styles.coverMeta}>{completedAt ? new Date(completedAt).toLocaleDateString() : ""}</Text>
      </Page>

      {/* One flowing body: no forced page breaks, so nothing is left two-thirds empty. */}
      <Page size="A4" style={styles.page}>
        <Header />
        <Text style={[styles.h1, { marginTop: 0 }]}>Executive Summary</Text>
        {executiveSummary && <Text style={styles.paragraph}>{executiveSummary}</Text>}

        <View style={styles.scoreBlock} wrap={false}>
          <Text style={styles.scoreNumber}>{overallScore ?? "—"}/100</Text>
          <Text style={styles.scoreBand}>{overallScore != null ? getScoreBand(overallScore) : "Not fully scorable"}</Text>
          {coverage && <Text style={{ fontSize: 9, color: COLORS.textSecondary, marginTop: 4 }}>{coverage.line}</Text>}
          {overallConfidence && <Text style={{ fontSize: 9, color: COLORS.textSecondary, marginTop: 2 }}>Confidence: {overallConfidence}</Text>}
        </View>

        <Text style={styles.h2}>Dimension Scores</Text>
        {ALL_DIMENSION_KEYS.map((key) => {
          const d = dimensionByKey.get(key);
          return (
            <View key={key} style={styles.dimensionBlock} wrap={false}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={styles.dimensionLabel}>{DIMENSION_LABELS[key]}</Text>
                <Text style={styles.dimensionScore}>{d?.score != null ? `${d.score}/100` : "N/A"}</Text>
              </View>
              {d?.summary ? <Text style={styles.dimensionSummary}>{d.summary}</Text> : null}
              {d?.score != null ? <Text style={styles.dimensionMeta}>Confidence: {d.confidence}</Text> : null}
            </View>
          );
        })}

        <Text style={styles.h1} minPresenceAhead={80}>
          What&apos;s Working
        </Text>
        {strengths.length > 0 ? (
          strengths.map((f, i) => (
            <View key={i} style={styles.findingItem} wrap={false}>
              <Text style={styles.findingTitle}>{f.title}</Text>
              <Text style={styles.findingDesc}>{f.description}</Text>
            </View>
          ))
        ) : (
          <Text style={styles.paragraph}>No clear strengths identified from the evidence available.</Text>
        )}

        <Text style={styles.h1} minPresenceAhead={80}>
          What Needs Attention
        </Text>
        {weaknesses.length > 0 ? (
          weaknesses.map((f, i) => (
            <View key={i} style={styles.findingItem} wrap={false}>
              <Text style={styles.findingTitle}>{f.title}</Text>
              <Text style={styles.findingDesc}>{f.description}</Text>
            </View>
          ))
        ) : (
          <Text style={styles.paragraph}>No significant weaknesses identified.</Text>
        )}

        {/* The action plan IS the recommendations: each item carries why it matters,
            the steps, and when to do it, so there is no separate recommendations list. */}
        {planSections.length > 0 ? (
          <>
            <Text style={styles.h1} minPresenceAhead={100}>
              Action Plan
            </Text>
            {planSections.map((section) => (
              <View key={section.key}>
                {section.items.map((item, i) => {
                  const itemView = (
                    <View key={i} style={styles.findingItem} wrap={false}>
                      {i === 0 ? <Text style={styles.h2}>{section.label}</Text> : null}
                      <Text style={styles.findingTitle}>{item.title}</Text>
                      {item.whyItMatters ? <Text style={styles.findingDesc}>{item.whyItMatters}</Text> : null}
                      {item.actionSteps.map((step, j) => (
                        <Text key={j} style={styles.planStep}>
                          • {step}
                        </Text>
                      ))}
                      {item.expectedImpact || item.difficulty ? (
                        <Text style={styles.planMeta}>
                          {[item.expectedImpact ? `Impact: ${item.expectedImpact}` : null, item.difficulty ? `Difficulty: ${item.difficulty}` : null]
                            .filter(Boolean)
                            .join("   ·   ")}
                        </Text>
                      ) : null}
                    </View>
                  );
                  return itemView;
                })}
              </View>
            ))}
          </>
        ) : recommendations.length > 0 ? (
          <>
            <Text style={styles.h1} minPresenceAhead={100}>
              Recommendations
            </Text>
            {recommendations.slice(0, 8).map((r, i) => (
              <View key={i} style={styles.findingItem} wrap={false}>
                <Text style={styles.findingTitle}>
                  {i + 1}. {r.title}
                </Text>
                <Text style={styles.findingDesc}>{r.description}</Text>
                {r.why_it_matters && <Text style={styles.findingDesc}>Why it matters: {r.why_it_matters}</Text>}
              </View>
            ))}
          </>
        ) : null}

        {(evidenceLimits.length > 0 || (coverage && coverage.unscored.length > 0)) && (
          <>
            <Text style={styles.h1} minPresenceAhead={100}>
              What This Audit Could Not See
            </Text>
            <Text style={styles.paragraph}>
              {coverage && coverage.unscored.length > 0
                ? "Scores only reflect what was actually observed. These gaps are why some dimensions are marked N/A or carry lower confidence; adding the missing material and running a new audit would include them."
                : "What this audit was and was not based on."}
            </Text>
            {evidenceLimits.map((line, i) => (
              <Text key={i} style={styles.planStep}>
                • {line}
              </Text>
            ))}
          </>
        )}

        {/* wrap={false}: never split the disclaimer across a page break. */}
        <Text style={styles.disclaimer} wrap={false}>
          This report was generated by an AI-assisted analysis of information you provided and evidence that was
          accessible at the time of the audit. It is a directional marketing health-check, not a substitute for
          professional marketing, legal, or financial advice. Scores reflect the evidence available at the time of
          the audit and may change as your brand or public presence changes.
        </Text>
        <Footer />
      </Page>
    </Document>
  );
}
