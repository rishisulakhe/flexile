# frozen_string_literal: true

class Internal::Settings::GithubController < Internal::Settings::BaseController
  after_action :verify_authorized

  def show
    authorize :github
    render json: github_status
  end

  def create
    authorize :github

    oauth_service = GithubOauthService.new
    token = oauth_service.exchange_code_for_token(code: params[:code])
    return render json: { error: "Invalid authorization code" }, status: :bad_request unless token

    github_user = oauth_service.fetch_user(access_token: token)
    return render json: { error: "Failed to fetch GitHub user" }, status: :bad_request unless github_user

    existing_user = User.where(github_uid: github_user["id"].to_s).where.not(id: Current.user.id).first
    if existing_user
      return render json: { error: "This GitHub account is already connected to another Flexile account" }, status: :conflict
    end

    Current.user.update!(
      github_uid: github_user["id"].to_s,
      github_username: github_user["login"],
      github_connected_at: Time.current
    )

    render json: { success: true, username: github_user["login"] }
  end

  def destroy
    authorize :github

    Current.user.update!(
      github_uid: nil,
      github_username: nil,
      github_connected_at: nil
    )

    head :no_content
  end

  private
    def github_status
      {
        connected: Current.user.github_connected?,
        username: Current.user.github_username,
        connected_at: Current.user.github_connected_at,
      }
    end
end
