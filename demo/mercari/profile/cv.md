<!--
MOCK CV — FICTIONAL TEST DATA. Every name, employer, date, and metric below is
invented for the Mercari crawl demo. Do not treat any of it as a real record.
To use the pipeline for real, copy this to cv.md in the project root and
replace the contents with your own.
-->

# Test Candidate

Backend / Platform Engineer — Tokyo, Japan
test.candidate@example.invalid · github.com/example-invalid · linkedin.com/in/example-invalid

## Summary

Backend engineer with 7 years building high-traffic transactional services. Works
mainly in Go and Python on Kubernetes, with a focus on payment and marketplace
systems where correctness under concurrency matters more than throughput charts.
Comfortable owning a service end to end: schema, API, rollout, on-call.

## Experience

### Senior Backend Engineer — Kaisha Marketplace K.K. (Tokyo) · 2022–present
- Owned the order-settlement service (Go, gRPC, PostgreSQL) handling ~1.2M
  transactions/day. Cut p99 latency from 840ms to 210ms by replacing a
  synchronous fan-out with a Kafka-backed outbox.
- Led the migration of 14 services from a shared monolith DB to per-service
  schemas. Zero-downtime, phased over 8 months.
- Built the idempotency layer now used by every write path in the payments
  domain; duplicate-charge incidents went from 6/quarter to 0.
- Mentored 3 mid-level engineers; ran the team's on-call handbook rewrite.

### Backend Engineer — Nihon Logistics Systems (Tokyo) · 2019–2022
- Built the carrier-integration platform (Python, FastAPI, Celery) connecting
  9 shipping partners behind one internal API.
- Introduced contract testing across team boundaries, which took integration
  regressions from ~2/release to near zero.
- Ran the GCP migration for the batch tier: Cloud Composer + BigQuery replaced
  a set of cron-driven ETL scripts.

### Software Engineer — Startup (Ho Chi Minh City) · 2017–2019
- Full-stack work on a B2B inventory product (Python/Django, PostgreSQL, Vue).
- First engineer on the reporting pipeline; grew it from nightly CSV dumps to a
  streaming aggregation layer serving in-app dashboards.

## Projects

- **outbox-go** — small library implementing the transactional outbox pattern
  for Go services on PostgreSQL. Used in production at current employer.
- **k8s-cost-lens** — CLI that maps Kubernetes workload requests to actual GCP
  spend per namespace. Written to settle an internal argument about noisy
  neighbors; ended up saving ~18% of a cluster's monthly bill.

## Education

**B.Eng, Computer Science** — Hanoi University of Science and Technology · 2017

## Skills

**Languages:** Go, Python, SQL, TypeScript (working)
**Infrastructure:** Kubernetes, Docker, Terraform, GCP (GKE, Pub/Sub, BigQuery), AWS (basics)
**Data:** PostgreSQL, Redis, Kafka, BigQuery, dbt
**Practices:** gRPC/protobuf, distributed tracing, contract testing, incident response, on-call

## Languages

Vietnamese (native) · English (professional working) · Japanese (JLPT N3)
