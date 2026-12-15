import assert from "node:assert/strict";
import {
  evaluateSafeMathExpr,
  validateAndNormalizeVisualSpec,
} from "../src/core/visual-solver-schema";
import {
  canAccessTenantScopedRecord,
  DEFAULT_NATIONAL_TENANT,
  resolveTenantIsolationScope,
} from "../src/worker/middleware/tenantResolver";

function runTests() {
  const nationalScope = resolveTenantIsolationScope(DEFAULT_NATIONAL_TENANT.tenantId);
  assert.deepEqual(nationalScope.params, ["tks-national"]);
  assert.ok(nationalScope.sqlFilter.includes("visibility_scope = 'federated_global'"));

  const tenantAScope = resolveTenantIsolationScope("partner-school-a");
  const tenantBScope = resolveTenantIsolationScope("partner-school-b");
  assert.deepEqual(tenantAScope.params, ["partner-school-a"]);
  assert.deepEqual(tenantBScope.params, ["partner-school-b"]);

  assert.equal(
    canAccessTenantScopedRecord(
      { tenant_id: "partner-school-a", visibility_scope: "tenant_only" },
      tenantAScope.params[0],
    ),
    true,
    "Tenant A should read its own tenant_only records",
  );

  assert.equal(
    canAccessTenantScopedRecord(
      { tenant_id: "partner-school-b", visibility_scope: "tenant_only" },
      tenantAScope.params[0],
    ),
    false,
    "Tenant A MUST NOT read Tenant B tenant_only records",
  );

  assert.equal(
    canAccessTenantScopedRecord(
      { tenant_id: "partner-school-a", visibility_scope: "tenant_only" },
      tenantBScope.params[0],
    ),
    false,
    "Tenant B MUST NOT read Tenant A tenant_only records",
  );

  assert.equal(
    canAccessTenantScopedRecord(
      { tenant_id: "tks-national", visibility_scope: "federated_global" },
      tenantAScope.params[0],
    ),
    true,
    "Tenant A should read federated_global records",
  );

  assert.equal(
    canAccessTenantScopedRecord(
      { tenant_id: "partner-school-a", visibility_scope: "federated_global" },
      tenantBScope.params[0],
    ),
    true,
    "Tenant B should read federated_global records",
  );

  assert.equal(Math.round(evaluateSafeMathExpr("x^3 - 3*x + 1", 2) * 1000) / 1000, 3);
  assert.equal(Math.round(evaluateSafeMathExpr("sin(0) + cos(0)", 0) * 1000) / 1000, 1);
  assert.ok(Number.isNaN(evaluateSafeMathExpr("process.exit(1)", 1)));
  assert.ok(Number.isNaN(evaluateSafeMathExpr("globalThis.fetch('x')", 1)));

  const normalized = validateAndNormalizeVisualSpec({
    visualType: "2d_function",
    stepsMarkdown: "Xét hàm bậc ba $y = x^3 - 3x$.",
    function2D: {
      expression: "x^3 - 3*x",
      domainX: [-4, 4],
      domainY: [-5, 5],
      keyPoints: [{ x: 1, y: -2, label: "CĐ/CT" }],
    },
    mermaidCode: "flowchart TD\nA[Tính y'] --> B[Giải y'=0]",
  });

  assert.equal(normalized.visualType, "2d_function");
  assert.equal(normalized.function2D?.expression, "x^3 - 3*x");
  assert.equal(normalized.function2D?.keyPoints?.length, 1);
  assert.ok(normalized.mermaidCode?.includes("flowchart TD"));

  console.log("ALL_TENANT_ISOLATION_AND_VISUAL_SOLVER_TESTS_PASSED");
}

runTests();
