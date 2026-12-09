# 🚀 AWS 3-Tier Production Architecture on Amazon EKS

[![AWS](https://img.shields.io/badge/AWS-Cloud_Architecture-FF9900?style=for-the-badge&logo=amazon-aws&logoColor=white)](https://aws.amazon.com/)
[![Kubernetes](https://img.shields.io/badge/Amazon_EKS-Kubernetes-326CE5?style=for-the-badge&logo=kubernetes&logoColor=white)](https://aws.amazon.com/eks/)
[![GitHub Actions](https://img.shields.io/badge/CI%2FCD-GitHub_Actions-2088FF?style=for-the-badge&logo=github-actions&logoColor=white)](https://github.com/features/actions)
[![Node.js](https://img.shields.io/badge/Backend-Node.js_%26_Express-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Nginx](https://img.shields.io/badge/Web_Tier-Nginx_Reverse_Proxy-009639?style=for-the-badge&logo=nginx&logoColor=white)](https://nginx.org/)

An end-to-end, production-grade **3-Tier Cloud Architecture** deployed on **Amazon EKS** in `ap-southeast-2` (Sydney), engineered with defense-in-depth networking, automated GitHub Actions CI/CD, TLS-encrypted data stores, shared persistent storage, in-memory caching, and edge security via **Amazon CloudFront** and **AWS WAF**.
---

## 📋 Table of Contents
- [🚀 AWS 3-Tier Production Architecture on Amazon EKS](#-aws-3-tier-production-architecture-on-amazon-eks)
  - [📋 Table of Contents](#-table-of-contents)
  - [🏗 Architecture Overview](#-architecture-overview)
  - [🔄 Traffic Flow \& Component Breakdown](#-traffic-flow--component-breakdown)
  - [🧪 Live Verification \& Dashboard Showcase](#-live-verification--dashboard-showcase)
    - [📸 Visual Proof of Deployment](#-visual-proof-of-deployment)
      - [1. End-to-End Frontend \& Backend Health Verification](#1-end-to-end-frontend--backend-health-verification)
      - [2. CloudFront Edge Headers \& WAF Protection (Chrome DevTools)](#2-cloudfront-edge-headers--waf-protection-chrome-devtools)
      - [3. Amazon EKS Cluster \& Running Pods (`kubectl get pods / ingress`)](#3-amazon-eks-cluster--running-pods-kubectl-get-pods--ingress)
      - [4. AWS Load Balancers (External \& Internal ALBs)](#4-aws-load-balancers-external--internal-albs)
      - [5. Data Tier: RDS MySQL, ElastiCache Valkey \& EFS](#5-data-tier-rds-mysql-elasticache-valkey--efs)
  - [🔒 Security Hardening \& Defense-in-Depth](#-security-hardening--defense-in-depth)
  - [⚙️ CI/CD Pipeline (GitHub Actions)](#️-cicd-pipeline-github-actions)
  - [🛠 Engineering Challenges \& Troubleshooting Log](#-engineering-challenges--troubleshooting-log)
  - [💡 Key Lessons Learned](#-key-lessons-learned)
  - [📸 Screenshot Checklist for Showcase](#-screenshot-checklist-for-showcase)
  - [👤 Author](#-author)

---

## 🏗 Architecture Overview

```mermaid
flowchart TB
    User([🌐 Global End Users]) -->|HTTPS| CF[Amazon CloudFront CDN + AWS WAF]
    CF -->|HTTP Only / Origin Prefix List| ExtALB[External ALB - Internet-Facing]
    
    subgraph VPC [AWS VPC: prod-arch-vpc 10.0.0.0/16]
        subgraph PublicSubnets [Public Subnets]
            ExtALB
            NAT[NAT Gateway]
        end

        subgraph EKS [Amazon EKS Cluster]
            subgraph WebTier [Web Tier - Private Subnets]
                Nginx[Nginx Web Pods]
            end

            IntALB[Internal ALB - Private]

            subgraph AppTier [Application Tier - Private Subnets]
                AppPods[Node.js / Express App Pods]
            end
        end

        subgraph DataTier [Data & Storage Tier - Isolated Private Subnets]
            EFS[(Amazon EFS\nShared POSIX Storage)]
            Valkey[(ElastiCache Valkey\nIn-Memory Cache - TLS)]
            RDS[(Amazon RDS MySQL 8.0\nRelational DB - TLS)]
        end
    end

    S3[(Amazon S3\nuzair-prod-media-2026)]

    ExtALB --> Nginx
    Nginx -->|/api/* Reverse Proxy| IntALB
    IntALB --> AppPods
    AppPods -->|NFS Port 2049| EFS
    AppPods -->|TLS Port 6379| Valkey
    AppPods -->|TLS Port 3306| RDS
    AppPods -.->|IAM / Bucket Config| S3
```

> 📸 **Architecture Diagram Screenshot:** Replace this block or add an exported PNG of your AWS Infrastructure Composer / Draw.io diagram below:
> ![AWS 3-Tier EKS Architecture Diagram](docs/images/01-architecture-diagram.png)

---

## 🔄 Traffic Flow & Component Breakdown

Every request traverses a strict multi-tier path designed to isolate backend workloads from direct internet exposure:

| Layer | AWS / Kubernetes Service | Role & Responsibility |
| :--- | :--- | :--- |
| **1. Edge & Security** | **Amazon CloudFront + AWS WAF** | Terminates public HTTPS (`d1r6nmg8k5klab.cloudfront.net`), caches static assets at global edge locations, and inspects incoming requests for SQLi/XSS attacks before they reach the VPC. |
| **2. External Ingress** | **Application Load Balancer (External)** | Provisioned via AWS Load Balancer Controller (`web-tier-ingress`). Accepts HTTP traffic **exclusively** from CloudFront's AWS-managed prefix list (`pl-b8a742d1`). |
| **3. Presentation Tier** | **Nginx Pods on EKS (`web-tier`)** | Serves the interactive frontend dashboard and reverse-proxies `/api/*` requests to the Internal ALB. |
| **4. Internal Ingress** | **Application Load Balancer (Internal)** | Provisioned via `app-tier-ingress` inside private subnets; decouples the web layer from application pods. |
| **5. Application Tier** | **Node.js & Express Pods (`app-tier`)** | Stateless API microservices (`GET /api/health`, `GET /api/test-all`) running across EKS worker nodes (`t3.small`) in private subnets. |
| **6. Shared File System** | **Amazon EFS (`fs-0a1a2e9a400857856`)** | Mounted at `/data/efs` across multiple `app-tier` pods via the EFS CSI Driver to provide concurrent read/write POSIX persistence. |
| **7. In-Memory Cache** | **Amazon ElastiCache (Valkey)** | Sub-millisecond caching over TLS (`port 6379`) with a 30-second TTL (`CACHE MISS` -> `CACHE HIT` across pods). |
| **8. Relational Database** | **Amazon RDS (MySQL 8.0)** | Managed relational database (`prod-mysql-db`) enforcing TLS (`ssl: { rejectUnauthorized: false }`) and `caching_sha2_password` authentication. |
| **9. Object Storage** | **Amazon S3 (`uzair-prod-media-2026`)** | Durable object storage bucket integrated with the application tier for media assets. |

---

## 🧪 Live Verification & Dashboard Showcase

The frontend includes a **"Test Full Backend Stack"** diagnostic panel that triggers `/api/test-all` across the entire architecture in real time:

```json
{
  "s3Bucket": "uzair-prod-media-2026",
  "efs": {
    "ok": true,
    "content": "Verified from Pod app-tier-6cb699f7f5-9xvbl at 2026-12-08T20:13:34.269Z"
  },
  "valkey": {
    "ok": true,
    "status": "CACHE MISS (Stored for 30s)",
    "value": "2026-12-08T20:13:34.302Z"
  },
  "rds": {
    "ok": true,
    "database": "prod-mysql-db",
    "totalRows": 6
  }
}
```

### 📸 Visual Proof of Deployment

#### 1. End-to-End Frontend & Backend Health Verification
> *Shows the live CloudFront HTTPS endpoint returning `"ok": true` across S3, EFS, ElastiCache Valkey, and RDS MySQL.*
>
> <img width="1593" height="791" alt="image" src="https://github.com/user-attachments/assets/423bc4fe-c0ef-484e-8297-5c7f982c57bb" />



#### 2. CloudFront Edge Headers & WAF Protection (Chrome DevTools)
> *Verifies `Via: 1.1 ...cloudfront.net`, `X-Amz-Cf-Pop`, and `X-Cache` headers confirming edge routing.*
>
> <img width="1004" height="776" alt="image" src="https://github.com/user-attachments/assets/9e193ba2-a47a-4b32-9099-956cede6b5a1" />


#### 3. Amazon EKS Cluster & Running Pods (`kubectl get pods / ingress`)
> *Shows `web-tier` and `app-tier` pods in `1/1 Running` state alongside External and Internal ALBs.*
>
> <img width="1366" height="827" alt="image" src="https://github.com/user-attachments/assets/6f6be8c1-f2c1-4ea0-a9d2-1ffc6e7e181d" />


#### 4. AWS Load Balancers (External & Internal ALBs)
> *Shows the two-tier ingress architecture in EC2 > Load Balancers.*
>
> <img width="1915" height="730" alt="image" src="https://github.com/user-attachments/assets/8da38f00-739d-4f49-8620-cf91e3b85db2" />


#### 5. Data Tier: RDS MySQL, ElastiCache Valkey & EFS
> *Shows active database, cache cluster, and EFS mount targets inside private VPC subnets.*
>
> <img width="1880" height="839" alt="image" src="https://github.com/user-attachments/assets/a8bcf4ce-729f-4df2-ad1a-8c6e0d1c9e3c" />
> <img width="1750" height="891" alt="image" src="https://github.com/user-attachments/assets/a98263de-e963-470c-a219-498ef0363f76" />
> <img width="1531" height="587" alt="image" src="https://github.com/user-attachments/assets/8ca44320-ee10-46c7-8c5c-b0da57d389b4" />


---

## 🔒 Security Hardening & Defense-in-Depth

1. **Zero Direct ALB Bypass (CloudFront Prefix List Lock-Down):**
   - Removed `0.0.0.0/0` from the External ALB security group (`sg-0e281dd9024562243`) and restricted inbound HTTP (`port 80`) strictly to AWS's managed origin-facing prefix list (`com.amazonaws.global.cloudfront.origin-facing` / `pl-b8a742d1`).
   - Direct requests to `*.elb.amazonaws.com` time out, forcing 100% of public traffic through **CloudFront + AWS WAF**.
2. **Security Group Chaining (Least Privilege):**
   - Instead of broad VPC CIDR rules (`10.0.0.0/16`), **RDS MySQL (`port 3306`)** and **ElastiCache Valkey (`port 6379`)** only accept inbound connections referencing the EKS cluster worker node security group ID (`eks-cluster-sg-...`).
3. **Encryption in Transit:**
   - Public traffic is encrypted via **HTTPS (TLS)** at CloudFront.
   - Internal database (`mysql2` with `ssl`) and cache (`ioredis` with `tls: {}`) connections enforce encrypted transport inside the VPC.
4. **Private Subnet Isolation:**
   - All EKS worker nodes, Internal ALB, EFS mount targets, Valkey nodes, and RDS instances reside in private subnets with outbound internet access routed through a **NAT Gateway**.

---

## ⚙️ CI/CD Pipeline (GitHub Actions)

Every push to the `main` branch automatically builds, pushes, and deploys updated container images to Amazon EKS:

```mermaid
flowchart LR
    Push[Git Push to main] --> GHA[GitHub Actions Workflow]
    GHA --> DockerBuild[Build Web & App Docker Images]
    DockerBuild --> ECR[Push Images to Amazon ECR]
    ECR --> KubeDeploy[Update EKS Deployments & Rollout]
```

> 📸 **GitHub Actions CI/CD Screenshot:**
> ![GitHub Actions Pipeline](docs/images/07-github-actions-cicd.png)

---

## 🛠 Engineering Challenges & Troubleshooting Log

Real-world cloud deployments rarely work on the first try. Below are the key production issues diagnosed and resolved during this build:

| Issue Encountered | Root Cause | Resolution |
| :--- | :--- | :--- |
| **`504 Gateway Timeout` on CloudFront** | CloudFront origin protocol policy was initially configured for HTTPS while the External ALB listener served HTTP (`port 80`), and subnet routing prevented edge reachability. | Placed the External ALB in public subnets and configured CloudFront origin protocol policy to **HTTP only**. |
| **`connect ETIMEDOUT` on ElastiCache Valkey & RDS** | Security groups for Valkey (`6379`) and RDS (`3306`) referenced an outdated node group SG ID after worker nodes were scaled/recreated. | Traced active ENIs on the running `app-tier` EC2 worker nodes and updated inbound rules to reference the active `eks-cluster-sg` ID. |
| **AWS SG Rule Modification Error** | AWS EC2 prevents changing an existing inbound rule's source type from an IPv4 CIDR (`0.0.0.0/0`) to a Prefix List (`pl-...`) or SG ID in place. | Deleted the legacy CIDR rules and created fresh inbound rules referencing the prefix list / security group ID. |
| **`caching_sha2_password` RSA Key Error in MySQL 8** | Node.js `mysql2` driver requires TLS or explicit public key retrieval when authenticating against MySQL 8's default `caching_sha2_password` plugin. | Configured `ssl: { rejectUnauthorized: false }` and `allowPublicKeyRetrieval: true` in `dbConfig`. |
| **`Unknown database 'prod-mysql-db'`** | `prod-mysql-db` was the RDS instance identifier rather than an initialized schema inside MySQL. | Updated the application startup/health flow to run `CREATE DATABASE IF NOT EXISTS` and `USE` dynamically before table creation. |

---

## 💡 Key Lessons Learned

- **Two-Tier Ingress Architecture on Kubernetes:** Learned how the AWS Load Balancer Controller provisions separate External and Internal ALBs via Kubernetes `Ingress` annotations to isolate frontend reverse proxies from backend APIs.
- **Cloud-Native Network Debugging:** Mastered isolating multi-hop latency and timeouts across CloudFront, ALBs, Kubernetes Pods, and managed databases using `kubectl logs`, `kubectl get ingress`, `curl`, and VPC Security Group flow analysis.
- **Distributed Caching & Shared Storage:** Observed firsthand how multiple stateless pods share state seamlessly using **Amazon EFS** for file storage and **ElastiCache Valkey** for TTL-based caching (`CACHE MISS` vs. `CACHE HIT`).
- **Infrastructure Security Hardening:** Gained practical experience locking down origin load balancers with AWS-managed CloudFront prefix lists and enforcing TLS across data-tier services.

---

## 📸 Screenshot Checklist for Showcase

Create a `docs/images/` folder in your repository and save your AWS screenshots with these exact filenames so every image in this `README.md` renders automatically:

1. `docs/images/01-architecture-diagram.png` — Visual diagram of your 3-tier architecture.
2. `docs/images/02-live-app-verification.png` — Your CloudFront web page (`https://d1r6nmg8k5klab.cloudfront.net`) showing the full green JSON output (`s3Bucket`, `efs`, `valkey`, `rds`).
3. `docs/images/03-cloudfront-devtools-headers.png` — Chrome DevTools **Network** tab showing `Via: CloudFront`, `X-Amz-Cf-Pop`, and `X-Cache` headers.
4. `docs/images/04-eks-pods-ingress.png` — CloudShell output of `kubectl get pods -o wide` and `kubectl get ingress`.
5. `docs/images/05-ec2-load-balancers.png` — AWS Console **EC2 > Load Balancers** showing both the External ALB and Internal ALB, plus the External ALB Security Group with `pl-b8a742d1`.
6. `docs/images/06-data-tier-rds-valkey-efs.png` — AWS Console views of `prod-mysql-db` (RDS), ElastiCache Valkey, and EFS (`fs-0a1a2e9a400857856`).
7. `docs/images/07-github-actions-cicd.png` — Successful green workflow run in your repository's **Actions** tab.

---

## 👤 Author

**Uzair Qaiser**  
Cloud & DevOps Engineer | AWS • Kubernetes (EKS) • CI/CD • Cloud Security
