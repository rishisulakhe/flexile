# frozen_string_literal: true

class Internal::Companies::Administrator::Settings::GithubController < Internal::Companies::BaseController
  def show
    authorize Current.company

    render json: github_status
  end

  def create
    authorize Current.company, :show?

    oauth_service = GithubOauthService.new
    token = oauth_service.exchange_code_for_token(code: params[:code])
    return render json: { error: "Invalid authorization code" }, status: :bad_request unless token

    orgs = oauth_service.fetch_user_orgs(access_token: token)
    return render json: { error: "Failed to fetch organizations" }, status: :bad_request unless orgs

    org = orgs.find { |o| o["login"].downcase == params[:org_name].to_s.downcase }
    return render json: { error: "Organization not found or you don't have access" }, status: :not_found unless org

    existing_company = Company.where(github_org_id: org["id"]).where.not(id: Current.company.id).first
    if existing_company
      return render json: { error: "This GitHub organization is already connected to another company" }, status: :conflict
    end

    Current.company.update!(
      github_org_id: org["id"],
      github_org_name: org["login"],
      github_org_connected_at: Time.current
    )

    render json: { success: true, org_name: org["login"] }
  end

  def destroy
    authorize Current.company, :show?

    Current.company.update!(
      github_org_id: nil,
      github_org_name: nil,
      github_org_connected_at: nil
    )

    head :no_content
  end

  def available_orgs
    authorize Current.company, :show?

    oauth_service = GithubOauthService.new
    token = oauth_service.exchange_code_for_token(code: params[:code])
    return render json: { error: "Invalid authorization code" }, status: :bad_request unless token

    orgs = oauth_service.fetch_user_orgs(access_token: token)
    return render json: { error: "Failed to fetch organizations" }, status: :bad_request unless orgs

    render json: { orgs: orgs.map { |o| { id: o["id"], name: o["login"], avatar_url: o["avatar_url"] } } }
  end

  private
    def github_status
      {
        connected: Current.company.github_org_connected?,
        org_name: Current.company.github_org_name,
        connected_at: Current.company.github_org_connected_at,
      }
    end
end
