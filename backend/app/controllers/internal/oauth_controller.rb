# frozen_string_literal: true

class Internal::OauthController < Internal::BaseController
  include UserDataSerialization, JwtAuthenticatable, ApiTokenAuthenticatable

  skip_before_action :verify_authenticity_token

  def create
    email = params[:email].to_s.strip.downcase
    provider = params[:provider].to_s

    if provider == "github" && params[:github_uid].present?
      return handle_github_signin(email)
    end

    handle_standard_oauth(email)
  end

  private
    def handle_github_signin(email)
      github_uid = params[:github_uid].to_s
      github_username = params[:github_username].to_s

      user = User.find_by(github_uid: github_uid)
      if user
        user.update!(current_sign_in_at: Time.current)
        return success_response_with_jwt(user)
      end

      if email.present?
        user = User.find_by(email: email)
        if user
          user.update!(
            github_uid: github_uid,
            github_username: github_username,
            github_connected_at: Time.current,
            current_sign_in_at: Time.current
          )
          return success_response_with_jwt(user)
        end
      end

      if email.blank?
        render json: { error: "GitHub account has no public email. Please set a public email in your GitHub profile." }, status: :bad_request
        return
      end

      result = SignUpUser.new(
        user_attributes: {
          email: email,
          confirmed_at: Time.current,
          github_uid: github_uid,
          github_username: github_username,
          github_connected_at: Time.current,
        },
        ip_address: request.remote_ip
      ).perform

      if result[:success]
        success_response_with_jwt(result[:user], :created)
      else
        render json: { error: result[:error_message] }, status: :unprocessable_entity
      end
    end

    def handle_standard_oauth(email)
      if email.blank?
        render json: { error: "Email is required" }, status: :bad_request
        return
      end

      user = User.find_by(email: email)
      if user
        user.update!(current_sign_in_at: Time.current)
        return success_response_with_jwt(user)
      end

      result = SignUpUser.new(user_attributes: { email: email, confirmed_at: Time.current }, ip_address: request.remote_ip).perform

      if result[:success]
        success_response_with_jwt(result[:user], :created)
      else
        render json: { error: result[:error_message] }, status: :unprocessable_entity
      end
    end
end
