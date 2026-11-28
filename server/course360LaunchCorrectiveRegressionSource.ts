import ts from "typescript";
/** Resolve only a declared handler actually called by the exported live router.
 * Dead/unrelated objects and uncalled helper bodies cannot satisfy inherited assertions. */
export function course360LaunchCorrectiveCalledHelper(source: string, procedure: string, helper: string) {
  const ast = ts.createSourceFile("router.ts", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const routers = ast.statements.filter((node): node is ts.VariableStatement => ts.isVariableStatement(node) && !!node.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword))
    .flatMap(node => node.declarationList.declarations).filter(node => ts.isIdentifier(node.name) && node.name.text === "lmsLearnerRouter");
  if (routers.length !== 1) throw new Error("Corrective live exported router must resolve exactly once");
  const init = routers[0].initializer;
  if (!init || !ts.isCallExpression(init) || !ts.isIdentifier(init.expression) || init.expression.text !== "router" || init.arguments.length !== 1 || !ts.isObjectLiteralExpression(init.arguments[0])) throw new Error("Corrective live router contract changed");
  const procedures = init.arguments[0].properties.filter((node): node is ts.PropertyAssignment => ts.isPropertyAssignment(node) && node.name.getText(ast) === procedure);
  if (procedures.length !== 1) throw new Error("Corrective procedure must resolve exactly once");
  const handler = procedures[0].initializer;
  if (!ts.isCallExpression(handler) || !ts.isPropertyAccessExpression(handler.expression) || !["mutation", "query"].includes(handler.expression.name.text) || handler.arguments.length !== 1 || !ts.isIdentifier(handler.arguments[0]) || handler.arguments[0].text !== helper) throw new Error("Corrective helper is not the route's actual handler");
  const helpers = ast.statements.filter((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === helper);
  if (helpers.length !== 1) throw new Error("Corrective helper must resolve exactly once");
  return procedures[0].getText(ast) + "\n" + helpers[0].getText(ast);
}
