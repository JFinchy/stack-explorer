# Kubernetes band, service mesh, production foundations and readiness checklist

Branch: `triggerfish`
Files changed: `js/catalog/content/infra-kubernetes.js` (new), `js/catalog/content/infra-production-foundations.js` (new), `js/catalog/structure-readiness.js` (new), `js/app/widgets-k8s.js` (new), `js/catalog/structure-infra.js`, `js/catalog/content/infra-ip-access-firewalls.js`, `css/app.css`, `check.mjs`, `tests/browser-suite.js`

## What to verify

When Compute is EKS, a new "Inside the Kubernetes cluster" band appears with node provisioning and service mesh pickers and two widgets. A new "Production foundations" band holds a readiness checklist that scores the current stack. Search, email and workflows were added to the Data and Async bands. Tests check the logic. A person needs to judge whether the cluster path and the checklist teach clearly and read well on a phone.

## Steps

1. Run `open index.html`. On **Infrastructure**, check that there is no Kubernetes band, then set **Compute** to **EKS**.
2. In **Inside the Kubernetes cluster (EKS)**, open a few chips (Pods, Services, Pod Identity, Karpenter). Switch **Service mesh** to Istio sidecar, Istio ambient and Linkerd, and check that the rule notes change.
3. Press **Play** and watch the EKS stop. Its label should mention the sidecar, ztunnel or pod IP, depending on the mesh.
4. In **Inside the cluster: one request's path**, try each mesh. The hops and the "Encryption between services" row should change.
5. In **Pods, nodes and autoscaling**, drag **Traffic**, switch the node provisioning buttons, and untick the autoscaler. Pending pods should appear in dashed boxes for the node options, and Fargate should show one box per pod.
6. Set **Node provisioning** to Fargate and **Service mesh** to Istio ambient. A warning should appear.
7. Scroll to **Production foundations** and use the **Production readiness checklist**: switch Startup, Growth and Enterprise. Then change picks (High availability to Single-AZ, Identity provider to roll-your-own, WAF off) and check that the matching items turn red. Open a few explainer links, including ones from other tabs (RUM, CI).
8. Repeat steps 4, 5 and 7 at a phone width (about 390 px).

## Pass criteria

The Kubernetes band shows only with EKS. Widgets follow their pickers. Checklist items flip between ✓ and ✗ as picks change, and every link opens an explainer. Nothing overflows or breaks mid-word at 390 px.
