#!/usr/bin/env bash
# One-time Google Cloud setup so GitHub Actions can deploy to Cloud Run
# without storing any service account keys (Workload Identity Federation).
#
# Usage:  bash scripts/setup-gcp.sh <GCP_PROJECT_ID> [github-owner/repo]
# Needs:  gcloud (logged in) and gh (logged in)
set -euo pipefail

PROJECT_ID="${1:?Usage: bash scripts/setup-gcp.sh <GCP_PROJECT_ID> [owner/repo]}"
REPO="${2:-$(gh repo view --json nameWithOwner -q .nameWithOwner)}"
REGION="us-east1"
SA_NAME="github-deployer"
POOL="github-pool"
PROVIDER="github-provider"

echo "Project: $PROJECT_ID"
echo "Repo:    $REPO"
gcloud config set project "$PROJECT_ID" >/dev/null

PROJECT_NUMBER=$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')
SA_EMAIL="$SA_NAME@$PROJECT_ID.iam.gserviceaccount.com"
COMPUTE_SA="$PROJECT_NUMBER-compute@developer.gserviceaccount.com"

echo ""
echo "==> Enabling APIs (takes a minute)"
gcloud services enable \
  compute.googleapis.com run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com \
  firestore.googleapis.com

echo ""
echo "==> Creating deployer service account"
gcloud iam service-accounts describe "$SA_EMAIL" >/dev/null 2>&1 || \
  gcloud iam service-accounts create "$SA_NAME" --display-name "GitHub Actions deployer"

for ROLE in roles/run.admin roles/iam.serviceAccountUser roles/cloudbuild.builds.editor \
            roles/artifactregistry.admin roles/storage.admin roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member "serviceAccount:$SA_EMAIL" --role "$ROLE" --condition=None >/dev/null
  echo "   granted $ROLE"
done

echo ""
echo "==> Letting Cloud Build build images and Cloud Run read/write Firestore"
# The default compute account is created when the Compute API is enabled; give it a moment
for i in $(seq 1 30); do
  gcloud iam service-accounts describe "$COMPUTE_SA" >/dev/null 2>&1 && break
  sleep 5
done
for ROLE in roles/cloudbuild.builds.builder roles/datastore.user; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member "serviceAccount:$COMPUTE_SA" --role "$ROLE" --condition=None >/dev/null
  echo "   granted $ROLE to default compute account"
done

echo ""
echo "==> Setting up Workload Identity Federation for $REPO"
gcloud iam workload-identity-pools describe "$POOL" --location=global >/dev/null 2>&1 || \
  gcloud iam workload-identity-pools create "$POOL" --location=global --display-name="GitHub Actions"

gcloud iam workload-identity-pools providers describe "$PROVIDER" \
  --location=global --workload-identity-pool="$POOL" >/dev/null 2>&1 || \
  gcloud iam workload-identity-pools providers create-oidc "$PROVIDER" \
    --location=global --workload-identity-pool="$POOL" \
    --display-name="GitHub" \
    --issuer-uri="https://token.actions.githubusercontent.com" \
    --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository" \
    --attribute-condition="assertion.repository=='$REPO'"

gcloud iam service-accounts add-iam-policy-binding "$SA_EMAIL" \
  --role="roles/iam.workloadIdentityUser" \
  --member="principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/$POOL/attribute.repository/$REPO" \
  >/dev/null

WIF_PROVIDER="projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/$POOL/providers/$PROVIDER"

echo ""
echo "==> Creating Firestore database (skipped if it exists)"
gcloud firestore databases describe --database="(default)" >/dev/null 2>&1 || \
  gcloud firestore databases create --location="$REGION" --type=firestore-native

echo ""
echo "==> Saving GitHub secrets"
gh secret set GCP_PROJECT_ID --repo "$REPO" --body "$PROJECT_ID"
gh secret set WIF_PROVIDER --repo "$REPO" --body "$WIF_PROVIDER"
gh secret set WIF_SERVICE_ACCOUNT --repo "$REPO" --body "$SA_EMAIL"
gh variable set STORAGE --repo "$REPO" --body "firestore"
gh variable set DEPLOY_ENABLED --repo "$REPO" --body "true"

echo ""
echo "All set. Every merge to main will now deploy to Cloud Run automatically."
