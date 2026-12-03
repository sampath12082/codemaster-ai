# Coverage requirements (backlog)

Provided by the owner on 2026-12-01 to be worked on later. **Stored only; none of it is implemented yet.**
The text below is the owner's, with layout converted to Markdown.

## Technology list (latest)

The owner sent this list after the levels below. It extends the seven technologies named under
"Technology coverage enforcement", so use this one where they differ. Order is as given.

1. Java (Core, Advanced, JVM, Concurrency, **Multithreading**)
2. Spring Boot
3. SQL Server
4. AWS
5. Hibernate/JPA
6. Design Patterns
7. System Design
8. Solution Architecture
9. Software Engineering Management
10. Python

Java multithreading was asked for specifically. The levels below give no separate skill tree for it or
for Solution Architecture, so both still need one.

## Technology coverage enforcement

The platform MUST prioritize depth over breadth.

Do NOT continuously add new technologies.

The primary objective is to create industry-leading coverage for the following technologies only:

1. Java
2. Spring Boot
3. Hibernate/JPA
4. SQL Server
5. AWS
6. Python
7. Software Engineering Management

For every technology, implement complete skill-tree coverage.

## Level 1: Knowledge map generation

For each technology generate:

- Domain
- Topic
- Sub-topic
- Concept
- Micro-concept

Example:

```
Java
 ├── Core Java
 │    ├── OOP
 │    │    ├── Inheritance
 │    │    ├── Polymorphism
 │    │    ├── Encapsulation
 │    │    ├── Abstraction
 │
 │    ├── Collections
 │    │    ├── ArrayList
 │    │    ├── LinkedList
 │    │    ├── HashMap
 │    │    ├── ConcurrentHashMap
 │
 │    ├── Concurrency
 │    │    ├── Thread
 │    │    ├── ExecutorService
 │    │    ├── CompletableFuture
 │    │    ├── Virtual Threads
 │
 │    ├── JVM
 │    ├── GC
 │    ├── Memory
 │    ├── Performance
```

The platform should eventually cover every leaf node.

## Level 2: Question types

Every concept must produce questions in multiple formats.

1. MCQ
2. Multi-select MCQ
3. Fill in the blank
4. True/False
5. Output prediction
6. Debugging
7. Code completion
8. Coding challenge
9. Refactoring challenge
10. Scenario-based interview
11. Architecture review
12. Design decision
13. Production issue diagnosis
14. Real-world case study

No concept is considered fully covered until all question types exist.

## Level 3: Difficulty model

Each question should exist across:

- L1 Beginner
- L2 Basic
- L3 Intermediate
- L4 Advanced
- L5 Senior Engineer
- L6 Lead Engineer
- L7 Architect
- L8 Engineering Manager

Question difficulty should be measurable.

## Level 4: Version coverage

Coverage must include version-specific concepts.

- Java: 8, 11, 17, 21
- Spring Boot: 2.x, 3.x
- Python: 3.9+, 3.10+, 3.11+, 3.12+
- AWS: current AWS services and best practices

Questions should identify version relevance.

## Level 5: Practical coding coverage

Every coding technology must include:

- Concept questions
- Debugging questions
- Optimization questions
- Performance questions
- Code review questions
- Security questions
- Production support questions

Example (Spring Boot):

- Why application startup is slow?
- Memory leak investigation
- Circular dependency failure
- Transaction issue analysis
- JPA performance issue
- Security vulnerability review
- Thread pool tuning

## Level 6: Interview coverage

Generate interview questions across:

Company style: Amazon, Microsoft, Google, Meta, Uber, Atlassian, ServiceNow, Salesforce, Walmart, JPMorgan

Question categories:

- Technical
- System Design
- Leadership
- Behavioral
- Troubleshooting

## Level 7: Engineering management coverage

Create deep coverage in:

- People Management
- Performance Management
- Career Growth
- Hiring
- Interviewing
- Conflict Resolution
- Stakeholder Management
- Roadmapping
- Agile Delivery
- Risk Management
- Budgeting
- Execution Management
- Technical Leadership
- Architecture Governance
- Incident Management
- Program Management
- AI Adoption Strategy
- Engineering Metrics

Each topic should include:

- Situational questions
- Case studies
- Real-world examples
- Decision-making exercises

## Level 8: Learning gap detection

Track per user:

- Concept Mastery Score
- Subtopic Score
- Topic Score
- Technology Score

Identify:

- Weak Areas
- Frequently Failed Concepts
- Time Taken
- Accuracy Trends
- Retention Trends

Generate personalized learning plans.

## Level 9: Question quality rules

Reject generated questions if:

- Trivial
- Duplicates existing question
- Ambiguous
- Unrealistic
- Too easy for level
- Factually outdated

Require:

- Real-world relevance
- Production-grade scenarios
- Industry-standard practices

## Level 10: Coverage validation

Before release run automated audits.

For each technology calculate:

- Coverage %
- Missing Concepts
- Missing Difficulty Levels
- Missing Question Types
- Missing Version Coverage
- Missing Coding Challenges

Produce a Coverage Report.

Target:

- 95%+ Concept Coverage
- 95%+ Question Type Coverage
- 95%+ Difficulty Coverage
- 95%+ Version Coverage

Coverage below target must be flagged as incomplete.

## Level 11: Design patterns mastery

Design Patterns must be treated as a standalone technology domain.

Cover:

- **Creational:** Singleton, Factory, Abstract Factory, Builder, Prototype
- **Structural:** Adapter, Bridge, Composite, Decorator, Facade, Flyweight, Proxy
- **Behavioral:** Observer, Strategy, Command, Chain of Responsibility, Mediator, State, Template Method, Visitor, Interpreter, Iterator, Memento
- **Enterprise:** Repository, Unit of Work, Specification, CQRS, Event Sourcing, Domain Events, Saga, Outbox Pattern

For every pattern generate:

- Theory questions
- Identification questions
- When to use
- When NOT to use
- Interview questions
- Refactoring exercises
- Coding implementation challenges
- Design exercises
- Production use cases

Example:

- Scenario: current code contains 50 if-else blocks.
- Question: which design pattern should be used?
- Expected answer: Strategy Pattern
- Difficulty: Senior Engineer

## Level 12: Java-specific architecture

Cover:

- JVM Internals
- Garbage Collection
- Memory Architecture
- Concurrency Models
- Reactive Programming
- Event-Driven Architecture
- Distributed Systems
- Scalability Patterns

Questions should cover:

- Design decisions
- Tradeoffs
- Failure scenarios
- Performance bottlenecks
- Production incidents

## Level 13: Spring Boot architecture

Cover:

- Monolith Architecture
- Modular Monolith
- Microservices
- Event Driven Architecture
- Hexagonal Architecture
- Clean Architecture
- Layered Architecture
- DDD

Patterns:

- API Gateway
- Service Discovery
- Circuit Breaker
- Bulkhead
- Retry
- CQRS
- Saga
- Event Sourcing
- Outbox
- Distributed Cache

Scenarios:

- Build Payroll System
- Build Banking System
- Build E-Commerce Platform
- Build ERP System
- Build HRMS System

## Level 14: AWS solution architecture

Cover architectures using:

- **Compute:** EC2, ECS, EKS, Lambda
- **Storage:** S3, EFS, RDS, DynamoDB
- **Messaging:** SQS, SNS, EventBridge
- **Integration:** API Gateway
- **Security:** IAM, KMS, Secrets Manager
- **Monitoring:** CloudWatch, CloudTrail

Generate questions about:

- Cost optimization
- Scalability
- Reliability
- Security
- Recovery
- Multi-region deployment

## Level 15: SQL Server architecture

Cover:

- Database Design
- OLTP
- OLAP
- Indexing Strategies
- Normalization
- Denormalization
- Partitioning
- Replication
- HA/DR
- Query Optimization

Scenario examples:

- Slow query investigation
- Deadlock resolution
- Database scaling
- Reporting architecture
- Data archival

## Level 16: Hibernate/JPA architecture

Cover:

- Entity Lifecycle
- Persistence Context
- Caching
- Transactions
- Locking
- Query Optimization

Known production problems:

- N+1 Queries
- Lazy Loading Issues
- Cartesian Product
- Excessive Fetching
- Transaction Boundaries

Generate debugging challenges.

## Level 17: System design

Create system design tracks:

- Level 1: Basic Design
- Level 2: Intermediate Design
- Level 3: Senior Engineer Design
- Level 4: Architect Design
- Level 5: Engineering Manager Review

Sample systems:

- URL Shortener
- Netflix
- Uber
- WhatsApp
- Instagram
- Payroll Platform
- Banking System
- Trading Platform
- ERP System
- HRMS System

For each system cover:

- Requirements
- Capacity Estimation
- High Level Design
- Detailed Design
- Database Design
- Caching
- Messaging
- Security
- Monitoring
- Deployment
- Cost Estimation
- Scaling Strategy

## Level 18: Architecture review exercises

Provide exercises where the user acts as architect.

Present an architecture diagram and ask:

- What is wrong?
- What are bottlenecks?
- Security concerns?
- Scalability issues?
- Reliability gaps?
- Cost issues?

The user must recommend improvements.

## Level 19: Real production incidents

Generate incident simulations. Examples:

- CPU 100%
- Memory leak
- DB deadlock
- Kafka lag
- AWS outage
- API latency spike
- Cache failure
- Thread pool exhaustion
- Connection pool exhaustion
- Payment processing failure

Require root cause analysis.

## Level 20: Complete mastery coverage matrix

Every topic must generate content across:

1. Theory
2. Coding
3. Debugging
4. Refactoring
5. Design Patterns
6. Architecture
7. System Design
8. Performance
9. Security
10. Scalability
11. Reliability
12. Cost Optimization
13. Leadership
14. Real Production Scenarios
15. Interview Readiness

Coverage is not complete until all dimensions are satisfied.

## Progress: OOP, SOLID and patterns, system design, CI/CD governance (2026-12-03)

Tracked as focus areas A to D in `coverage/focus.yml` and reported in `docs/COVERAGE_REPORT.md`. Target: 95% on concept, question-type and difficulty coverage.

| Area | Leaves | Status |
|---|---|---|
| A. OOP (Java) | 15 | Done. 210 items, 14 formats x L1 to L8 per leaf. 100% on all three metrics. |
| B. SOLID, patterns, architecture styles | 34 | Done. 476 items (java-600 to java-1033, spring-100 to spring-141), 14 formats x L1 to L8 per leaf. 100% on all three metrics. Spring leaves use manual-review for the code formats, because the app runner grades only JAVA and PYTHON. |
| C. System design | 28 | Done. 392 tags (ds-1000 to ds-1374 plus the earlier ds-1xx items), 14 formats x L1 to L8 per leaf; URL shortener, rate limiter and payments keep their original item and add the 13 other formats. 100% on all three metrics. Code formats are manual-review with model answers that were compiled and run against tests. |
| D. CI/CD governance | 16 | In progress. Map complete. `cicd-pipeline-quality-gates` and the first 8 leaves (branch protection, environment promotion, trunk versus gitflow, release and rollback, feature flags, database migrations, secrets, policy as code; ds-2000 to ds-2111) have 14 items each. Still to write: supply chain, IaC review, change management and audit, DORA metrics, architecture governance, AWS delivery services, AWS guardrails. ENGINEERING_MANAGEMENT governance scenarios are not written (that technology has no concept map). |

Authoring rules learned along the way are in `content/README.md` (explicit `level`, formats as types, the runner grades only JAVA and PYTHON, hidden-test and blank-answer leak checks).
